-- ============================================================
-- Bếp Việt - Bảng đăng ký Thông báo đẩy Web Push (Supabase)
-- Chạy tệp này trong SQL Editor của Supabase sau schema.sql.
-- Yêu cầu thêm biến môi trường:
--   Frontend: VITE_WEB_PUSH_PUBLIC_KEY (VAPID public key, base64url)
--   Edge Function: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET
-- ============================================================

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  topics jsonb not null default '{"cooking":true,"community":true,"news":true,"water":false}'::jsonb,
  quiet_hours jsonb not null default '{"enabled":false,"from":"22:00","to":"06:00"}'::jsonb,
  reminder_times jsonb not null default '{"breakfastTime":"07:00","lunchTime":"11:30","dinnerTime":"17:30"}'::jsonb,
  timezone text not null default 'Asia/Ho_Chi_Minh',
  language text not null default 'vi',
  user_agent text not null default '',
  last_notified_slot text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint push_subscriptions_user_endpoint_unique unique (user_id, endpoint),
  constraint push_subscriptions_endpoint_https check (
    endpoint ~ '^https://(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'
    and char_length(endpoint) between 16 and 2048
  ),
  constraint push_subscriptions_p256dh_len check (char_length(p256dh) between 16 and 256),
  constraint push_subscriptions_auth_len check (char_length(auth) between 8 and 128),
  constraint push_subscriptions_language_valid check (language in ('vi', 'en')),
  constraint push_subscriptions_tz_len check (char_length(timezone) between 1 and 64),
  constraint push_subscriptions_ua_len check (char_length(user_agent) <= 256),
  constraint push_subscriptions_slot_len check (char_length(last_notified_slot) <= 64),
  constraint push_subscriptions_json_bounds check (
    jsonb_typeof(topics) = 'object' and octet_length(topics::text) <= 512
    and jsonb_typeof(quiet_hours) = 'object' and octet_length(quiet_hours::text) <= 512
    and jsonb_typeof(reminder_times) = 'object' and octet_length(reminder_times::text) <= 512
  )
);

alter table public.push_subscriptions add column if not exists last_notified_slot text not null default '';
-- Enforce new writes without rejecting installations with legacy subscriptions.
alter table public.push_subscriptions drop constraint if exists push_subscriptions_endpoint_https;
alter table public.push_subscriptions add constraint push_subscriptions_endpoint_https check (
  endpoint ~ '^https://(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'
  and char_length(endpoint) between 16 and 2048
) not valid;
alter table public.push_subscriptions drop constraint if exists push_subscriptions_slot_len;
alter table public.push_subscriptions add constraint push_subscriptions_slot_len check (char_length(last_notified_slot) <= 64) not valid;
alter table public.push_subscriptions drop constraint if exists push_subscriptions_json_bounds;
alter table public.push_subscriptions add constraint push_subscriptions_json_bounds check (
  jsonb_typeof(topics) = 'object' and octet_length(topics::text) <= 512
  and jsonb_typeof(quiet_hours) = 'object' and octet_length(quiet_hours::text) <= 512
  and jsonb_typeof(reminder_times) = 'object' and octet_length(reminder_times::text) <= 512
) not valid;

create index if not exists idx_push_subscriptions_user_updated_id
  on public.push_subscriptions (user_id, updated_at desc, id desc);
drop index if exists public.idx_push_subscriptions_user_updated;

alter table public.push_subscriptions enable row level security;
alter table public.push_subscriptions force row level security;

drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own"
  on public.push_subscriptions for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own"
  on public.push_subscriptions for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own"
  on public.push_subscriptions for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_delete_own"
  on public.push_subscriptions for delete
  to authenticated
  using (auth.uid() = user_id);

revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

create or replace function public.push_subscriptions_touch()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists push_subscriptions_touch on public.push_subscriptions;
create trigger push_subscriptions_touch
  before insert or update on public.push_subscriptions
  for each row execute function public.push_subscriptions_touch();

-- Giới hạn tối đa 10 thiết bị đăng ký đẩy trên mỗi tài khoản để chống tràn hàng đợi cron.
create or replace function public.enforce_push_subscription_limit()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text, 0));
  delete from public.push_subscriptions
  where id in (
    select id
    from public.push_subscriptions
    where user_id = new.user_id and id <> new.id
    order by updated_at desc, id desc
    offset 9
  );
  return new;
end;
$$;

drop trigger if exists enforce_push_subscription_limit on public.push_subscriptions;
create trigger enforce_push_subscription_limit
  after insert on public.push_subscriptions
  for each row execute function public.enforce_push_subscription_limit();
