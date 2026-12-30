-- Run after daily_recipes.sql (public.is_world_dish_admin).
begin;
create table if not exists public.community_items (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  revision uuid not null default gen_random_uuid(),
  item jsonb not null check (item->>'moderationStatus' in ('pending','approved','rejected'))
);
create index if not exists community_items_owner on public.community_items(owner_id);
alter table public.community_items enable row level security;
revoke all on public.community_items from public, anon, authenticated;
grant select on public.community_items to anon, authenticated;
drop policy if exists community_read on public.community_items;
create policy community_read on public.community_items for select to anon, authenticated using (
  item->>'moderationStatus' = 'approved' or owner_id = (select auth.uid())
  or (select public.is_world_dish_admin())
);

create or replace function public.change_community_item(
  action text, item_id text, expected uuid, payload jsonb default null, reason text default null
) returns public.community_items
language plpgsql security definer set search_path = pg_catalog as $$
declare
  actor uuid := auth.uid();
  admin boolean := public.is_world_dish_admin();
  row_item public.community_items;
  doc jsonb;
  kind text;
  stamp timestamptz := clock_timestamp();
begin
  if actor is null then raise insufficient_privilege; end if;
  select * into row_item from public.community_items where id = item_id for update;
  if row_item.revision is distinct from expected then
    raise exception 'Refresh before changing this item';
  end if;

  if action = 'submit' then
    if row_item.owner_id is not null and row_item.owner_id <> actor then raise insufficient_privilege; end if;
    kind := payload->>'postType';
    if item_id is null or item_id !~ '^(custom-recipe|status|announcement)-[A-Za-z0-9_-]{1,100}$'
      or payload is null or octet_length(payload::text) > 2097152
      or coalesce(kind,'') not in ('recipe','status','announcement')
      or (kind = 'announcement' and not admin)
      or (payload->'isPrivate') is distinct from 'false'::jsonb
      or coalesce(trim(payload#>>'{author,name}'),'') = ''
      or jsonb_typeof(payload#>'{author,name}') <> 'string'
      or exists (select 1 from unnest(array['title','description','image','category','mealTime','region','difficulty']) k
                 where jsonb_typeof(payload->k) is distinct from 'string')
      or (payload->>'image' <> ''
          and payload->>'image' !~* '^/images/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.(?:jpe?g|webp|png|svg)$'
          and payload->>'image' !~* '^data:image/(?:jpeg|png|webp|avif);base64,[A-Za-z0-9+/=]+$'
          and (length(payload->>'image') > 2048
               or payload->>'image' !~* '^https://[^/@\s<>"]+/'
               or payload->>'image' ~* '\.svg(?:$|\?)'))
      or exists (select 1 from unnest(array['servings','prepTimeMinutes','cookTimeMinutes','calories','protein','carbs','fat']) k
                 where jsonb_typeof(payload->k) is distinct from 'number')
      or exists (select 1 from jsonb_each(payload) f where f.key in ('country','countryCode','cuisineZone','videoPreviewUrl')
                 and jsonb_typeof(f.value) <> 'string')
      or (payload ? 'videoPreviewUrl' and payload->>'videoPreviewUrl' !~* '^https://(assets[.]mixkit[.]co/videos/|(www[.]|m[.])?(youtube[.]com/watch[?]v=|youtu[.]be/|tiktok[.]com/))')
      or jsonb_typeof(payload->'ingredients') is distinct from 'array'
      or jsonb_typeof(payload->'steps') is distinct from 'array'
      or jsonb_typeof(payload->'tags') is distinct from 'array'
      or (kind = 'recipe' and (trim(payload->>'title') = '' or payload->'ingredients' = '[]' or payload->'steps' = '[]'))
      or (kind <> 'recipe' and trim(payload->>'description') = '')
    then raise exception 'Invalid submission'; end if;

    if exists (select 1 from jsonb_array_elements(payload->'ingredients') i
               where jsonb_typeof(i->'name') is distinct from 'string'
                  or jsonb_typeof(i->'amount') is distinct from 'string'
                  or jsonb_typeof(i->'unit') is distinct from 'string'
                  or exists (select 1 from jsonb_each(i) f where jsonb_typeof(f.value) <> 'string'))
      or exists (select 1 from jsonb_array_elements(payload->'steps') s
                 where jsonb_typeof(s->'instruction') is distinct from 'string'
                    or exists (select 1 from jsonb_each(s) f where jsonb_typeof(f.value) <>
                      case when f.key in ('stepNumber','timerSeconds') then 'number' else 'string' end))
      or exists (select 1 from jsonb_array_elements(payload->'tags') t where jsonb_typeof(t) <> 'string')
      or exists (select 1 from jsonb_each(coalesce(payload->'communityMeta','{}')) m where jsonb_typeof(m.value) <> 'string')
    then raise exception 'Invalid content'; end if;

    select jsonb_object_agg(key,value) into doc from jsonb_each(payload)
      where key in ('title','description','category','mealTime','region','difficulty','image',
        'servings','prepTimeMinutes','cookTimeMinutes','calories','protein','carbs','fat',
        'ingredients','steps','tags','communityMeta','country','countryCode','cuisineZone','videoPreviewUrl');
    doc := doc || jsonb_build_object(
      'titleEn',payload->'title','descriptionEn',payload->'description',
      'id',item_id,'postType',kind,'isCustom',true,'isPrivate',false,'isCommunityShared',true,
      'author',jsonb_build_object('id',actor,'name',left(payload#>>'{author,name}',100),'avatar','',
        'badgeTitle',case when admin then 'Quản Trị Viên' else 'Thành Viên' end),
      'createdAt',coalesce(row_item.item->'createdAt',to_jsonb(stamp)),'updatedAt',stamp,
      'moderationStatus',case when admin then 'approved' else 'pending' end,
      'comments','[]'::jsonb,'likesCount',0);
    if expected is null then
      insert into public.community_items(id,owner_id,item) values(item_id,actor,doc) returning * into row_item;
    else
      update public.community_items set item = doc, revision = gen_random_uuid()
        where id = item_id returning * into row_item;
    end if;
  elsif action = 'withdraw' and (row_item.owner_id = actor or admin) then
    delete from public.community_items where id = item_id;
    return null;
  elsif admin and action in ('approve','reject') and row_item.item->>'moderationStatus' = 'pending' then
    if action = 'reject' and coalesce(length(trim(reason)),0) not between 1 and 500 then
      raise exception 'Rejection reason required';
    end if;
    doc := row_item.item || jsonb_build_object('updatedAt',stamp,
      'moderationStatus',case when action = 'approve' then 'approved' else 'rejected' end);
    if action = 'reject' then doc := doc || jsonb_build_object('moderationNote',trim(reason)); end if;
    update public.community_items set item = doc, revision = gen_random_uuid()
      where id = item_id returning * into row_item;
  else
    raise insufficient_privilege;
  end if;
  return row_item;
end $$;
revoke all on function public.change_community_item(text,text,uuid,jsonb,text) from public, anon, authenticated;
grant execute on function public.change_community_item(text,text,uuid,jsonb,text) to authenticated;
commit;
