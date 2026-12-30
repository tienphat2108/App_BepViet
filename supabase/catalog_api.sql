begin;

-- Catalog API mo rong: tach cot tom tat (danh sach 24 mon) va cot chi tiet (nguyen lieu, buoc nau)
-- de toi uu bo nho, bang thong Free Tier va toc do truy van O(log N) cho 3.000 - 100.000+ mon.

create or replace function public.catalog_normalize_text(p_text text)
returns text
language sql immutable strict
set search_path = pg_catalog
as $$
  select btrim(
    regexp_replace(
      lower(
        regexp_replace(
          translate(
            normalize(coalesce(p_text, ''), NFD),
            U&'\0111\0110',
            'dd'
          ),
          U&'[\0300-\036F]',
          '',
          'g'
        )
      ),
      '[^a-z0-9]+',
      ' ',
      'g'
    )
  );
$$;

create table if not exists public.catalog_recipes (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9:_-]{2,95}$'),
  title_key text not null unique check (char_length(title_key) between 2 and 240),
  source_provider text not null check (
    source_provider in ('bepviet', 'themealdb', 'github-bbc', 'github-dummyjson', 'github-kodeco', 'wikibooks', 'open-json', 'community')
  ),
  source_id text not null check (char_length(source_id) between 1 and 120),
  source_url text check (source_url is null or (char_length(source_url) <= 2048 and source_url ~ '^https?://')),
  status text not null default 'published' check (status in ('draft', 'published', 'rejected')),
  -- Cac cot tom tat (nhe, tra ve khi duyet/tim kiem danh sach)
  title text not null check (char_length(title) between 1 and 200),
  title_en text not null default '' check (char_length(title_en) <= 200),
  description text not null default '' check (char_length(description) <= 1000),
  description_en text not null default '' check (char_length(description_en) <= 1000),
  category text not null check (category in ('man', 'canh', 'xao', 'chay', 'sang', 'trang_mieng')),
  meal_time text not null default 'trua' check (meal_time in ('sang', 'trua', 'toi', 'all')),
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  region text not null default 'all' check (region in ('bac', 'trung', 'nam', 'all')),
  cuisine_zone text not null default 'all' check (
    cuisine_zone in ('all', 'vietnam', 'western', 'asia_east', 'asia_southeast', 'americas', 'south_asia')
  ),
  country text not null default '' check (char_length(country) <= 80),
  country_code text not null default '' check (country_code = '' or country_code ~ '^[A-Z]{2}$'),
  prep_time_minutes integer not null default 0 check (prep_time_minutes between 0 and 1440),
  cook_time_minutes integer not null default 0 check (cook_time_minutes between 0 and 1440),
  servings integer not null default 4 check (servings between 1 and 50),
  calories integer not null default 350 check (calories between 1 and 5000),
  protein integer not null default 15 check (protein between 0 and 1000),
  carbs integer not null default 30 check (carbs between 0 and 1000),
  fat integer not null default 12 check (fat between 0 and 1000),
  image text not null check (char_length(image) between 1 and 2048 and (image ~ '^https://' or image ~ '^/images/')),
  tags text[] not null default '{}',
  ingredient_keys text[] not null default '{}',
  search_text text not null default '',
  search_vector tsvector generated always as (to_tsvector('simple', coalesce(search_text, ''))) stored,
  -- Cac cot chi tiet (nang, chi tai khi mo 1 mon)
  ingredients jsonb not null default '[]'::jsonb check (jsonb_typeof(ingredients) = 'array'),
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array'),
  author jsonb not null default '{"name":"Bep Viet","avatar":""}'::jsonb check (jsonb_typeof(author) = 'object'),
  nutrition_reference text check (nutrition_reference is null or char_length(nutrition_reference) <= 1000),
  published_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (source_provider, source_id)
);

-- Chi muc phan trang keyset O(log N) va loc nhanh khong quet toan bang
create index if not exists catalog_recipes_published_feed_idx
  on public.catalog_recipes (published_at desc, id desc)
  where status = 'published';

create index if not exists catalog_recipes_category_idx
  on public.catalog_recipes (category, published_at desc, id desc)
  where status = 'published';

create index if not exists catalog_recipes_country_idx
  on public.catalog_recipes (country_code, published_at desc, id desc)
  where status = 'published' and country_code <> '';

create index if not exists catalog_recipes_zone_idx
  on public.catalog_recipes (cuisine_zone, published_at desc, id desc)
  where status = 'published';

create index if not exists catalog_recipes_search_vector_idx
  on public.catalog_recipes using gin (search_vector)
  where status = 'published';

create index if not exists catalog_recipes_ingredient_keys_idx
  on public.catalog_recipes using gin (ingredient_keys)
  where status = 'published';

alter table public.catalog_recipes enable row level security;
alter table public.catalog_recipes force row level security;

revoke all on public.catalog_recipes from public, anon, authenticated;
grant select on public.catalog_recipes to anon, authenticated;
grant select, insert, update, delete on public.catalog_recipes to service_role;

drop policy if exists catalog_recipes_public_read on public.catalog_recipes;
create policy catalog_recipes_public_read on public.catalog_recipes
  for select to anon, authenticated
  using (status = 'published');

-- Tim kiem va phan trang keyset: CHI tra cac cot tom tat (khong tra ingredients/steps jsonb).
create or replace function public.search_catalog_recipes(
  p_query text default null,
  p_category text default null,
  p_country_code text default null,
  p_cuisine_zone text default null,
  p_max_calories integer default null,
  p_max_minutes integer default null,
  p_ingredients text[] default null,
  p_cursor_published_at timestamptz default null,
  p_cursor_id text default null,
  p_limit integer default 24
)
returns table (
  id text,
  title text,
  title_en text,
  description text,
  description_en text,
  category text,
  meal_time text,
  difficulty text,
  region text,
  cuisine_zone text,
  country text,
  country_code text,
  prep_time_minutes integer,
  cook_time_minutes integer,
  servings integer,
  calories integer,
  protein integer,
  carbs integer,
  fat integer,
  image text,
  tags text[],
  ingredient_keys text[],
  source_provider text,
  source_id text,
  source_url text,
  nutrition_reference text,
  published_at timestamptz
)
language plpgsql stable security invoker
set search_path = pg_catalog
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 24), 48));
  v_norm_query text := null;
  v_tsquery tsquery := null;
  v_category text := nullif(btrim(coalesce(p_category, '')), '');
  v_country text := nullif(upper(btrim(coalesce(p_country_code, ''))), '');
  v_zone text := nullif(btrim(coalesce(p_cuisine_zone, '')), '');
  v_ingredients text[] := null;
begin
  if p_query is not null and char_length(btrim(p_query)) > 0 then
    v_norm_query := public.catalog_normalize_text(left(p_query, 80));
    if v_norm_query = '' then
      v_norm_query := null;
    else
      -- Dung prefix tsquery (tok:*) de giu chi muc GIN O(log N), khong quet toan bang.
      select to_tsquery('simple', string_agg(tok || ':*', ' & '))
        into v_tsquery
      from regexp_split_to_table(v_norm_query, '[[:space:]]+') as tok
      where tok <> '';
    end if;
  end if;

  if p_ingredients is not null and cardinality(p_ingredients) > 0 then
    select array_agg(distinct k)
      into v_ingredients
    from (
      select public.catalog_normalize_text(elem) as k
      from unnest(p_ingredients[1:10]) as elem
    ) s
    where k <> '';
  end if;

  return query
  select
    r.id,
    r.title,
    r.title_en,
    r.description,
    r.description_en,
    r.category,
    r.meal_time,
    r.difficulty,
    r.region,
    r.cuisine_zone,
    r.country,
    r.country_code,
    r.prep_time_minutes,
    r.cook_time_minutes,
    r.servings,
    r.calories,
    r.protein,
    r.carbs,
    r.fat,
    r.image,
    r.tags,
    r.ingredient_keys,
    r.source_provider,
    r.source_id,
    r.source_url,
    r.nutrition_reference,
    r.published_at
  from public.catalog_recipes r
  where r.status = 'published'
    and (v_category is null or v_category = 'all' or r.category = v_category)
    and (v_country is null or v_country = 'ALL' or r.country_code = v_country)
    and (v_zone is null or v_zone = 'all' or r.cuisine_zone = v_zone)
    and (p_max_calories is null or r.calories <= p_max_calories)
    and (p_max_minutes is null or (r.prep_time_minutes + r.cook_time_minutes) <= p_max_minutes)
    and (v_ingredients is null or r.ingredient_keys @> v_ingredients)
    and (
      v_tsquery is null
      or r.search_vector @@ v_tsquery
    )
    and (
      p_cursor_published_at is null
      or p_cursor_id is null
      or (r.published_at, r.id) < (p_cursor_published_at, p_cursor_id)
    )
  order by r.published_at desc, r.id desc
  limit v_limit + 1;
end;
$$;

-- Tai chi tiet day du (nguyen lieu + buoc nau) cho dung 1 mon khi nguoi dung mo.
create or replace function public.get_catalog_recipe(p_id text)
returns table (
  id text,
  title text,
  title_en text,
  description text,
  description_en text,
  category text,
  meal_time text,
  difficulty text,
  region text,
  cuisine_zone text,
  country text,
  country_code text,
  prep_time_minutes integer,
  cook_time_minutes integer,
  servings integer,
  calories integer,
  protein integer,
  carbs integer,
  fat integer,
  image text,
  tags text[],
  ingredient_keys text[],
  ingredients jsonb,
  steps jsonb,
  author jsonb,
  source_provider text,
  source_id text,
  source_url text,
  nutrition_reference text,
  published_at timestamptz
)
language sql stable security invoker
set search_path = pg_catalog
as $$
  select
    r.id,
    r.title,
    r.title_en,
    r.description,
    r.description_en,
    r.category,
    r.meal_time,
    r.difficulty,
    r.region,
    r.cuisine_zone,
    r.country,
    r.country_code,
    r.prep_time_minutes,
    r.cook_time_minutes,
    r.servings,
    r.calories,
    r.protein,
    r.carbs,
    r.fat,
    r.image,
    r.tags,
    r.ingredient_keys,
    r.ingredients,
    r.steps,
    r.author,
    r.source_provider,
    r.source_id,
    r.source_url,
    r.nutrition_reference,
    r.published_at
  from public.catalog_recipes r
  where r.status = 'published'
    and r.id = p_id
  limit 1;
$$;

revoke all on function public.catalog_normalize_text(text) from public;
grant execute on function public.catalog_normalize_text(text) to anon, authenticated, service_role;

revoke all on function public.search_catalog_recipes(text, text, text, text, integer, integer, text[], timestamptz, text, integer) from public;
grant execute on function public.search_catalog_recipes(text, text, text, text, integer, integer, text[], timestamptz, text, integer) to anon, authenticated, service_role;

revoke all on function public.get_catalog_recipe(text) from public;
grant execute on function public.get_catalog_recipe(text) to anon, authenticated, service_role;

-- Both seed files and API uploads use the same identity and moderation checks.
create or replace function public.ingest_catalog_recipes(p_records jsonb)
returns integer
language sql
security invoker
set search_path = pg_catalog
as $$
  with incoming as (
    select * from jsonb_populate_recordset(null::public.catalog_recipes, p_records)
  ), refreshed as (
    update public.catalog_recipes r
    set source_url = i.source_url,
        title = i.title,
        title_en = i.title_en,
        description = i.description,
        description_en = i.description_en,
        category = i.category,
        meal_time = i.meal_time,
        difficulty = i.difficulty,
        region = i.region,
        cuisine_zone = i.cuisine_zone,
        country = i.country,
        country_code = i.country_code,
        prep_time_minutes = i.prep_time_minutes,
        cook_time_minutes = i.cook_time_minutes,
        servings = i.servings,
        calories = i.calories,
        protein = i.protein,
        carbs = i.carbs,
        fat = i.fat,
        image = i.image,
        tags = i.tags,
        ingredient_keys = i.ingredient_keys,
        search_text = i.search_text,
        ingredients = i.ingredients,
        steps = i.steps,
        author = i.author,
        nutrition_reference = i.nutrition_reference,
        updated_at = clock_timestamp()
    from incoming i
    where r.id = i.id and r.title_key = i.title_key
      and r.source_provider = i.source_provider and r.source_id = i.source_id
      and r.status = 'published' and i.status = 'published'
    returning r.id
  ), added as (
    insert into public.catalog_recipes (
      id, title_key, source_provider, source_id, source_url, status, title, title_en,
      description, description_en, category, meal_time, difficulty, region, cuisine_zone,
      country, country_code, prep_time_minutes, cook_time_minutes, servings, calories,
      protein, carbs, fat, image, tags, ingredient_keys, search_text, ingredients,
      steps, author, nutrition_reference, published_at
    )
    select
      id, title_key, source_provider, source_id, source_url, status, title, title_en,
      description, description_en, category, meal_time, difficulty, region, cuisine_zone,
      country, country_code, prep_time_minutes, cook_time_minutes, servings, calories,
      protein, carbs, fat, image, tags, ingredient_keys, search_text, ingredients,
      steps, author, nutrition_reference, published_at
    from incoming
    where status = 'published' and id not in (select id from refreshed)
    on conflict do nothing
    returning id
  )
  select (select count(*) from refreshed)::integer + (select count(*) from added)::integer;
$$;

revoke all on function public.ingest_catalog_recipes(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_catalog_recipes(jsonb) to service_role;

commit;
