-- ============================================================
-- Bếp Việt - máy chủ đồng bộ tài khoản (Supabase)
-- Chạy toàn bộ tệp này trong SQL Editor của dự án Supabase.
-- Ứng dụng kết nối bằng URL + anon key đặt ở biến môi trường khi build:
--   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
-- Không dán service_role key vào frontend.
-- ============================================================

-- 1) Bảng dữ liệu đồng bộ: mỗi hàng là một nhóm dữ liệu của một tài khoản.
create table if not exists public.user_sync (
  user_id uuid not null references auth.users (id) on delete cascade,
  data_key text not null,
  value text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, data_key),
  constraint user_sync_key_len check (char_length(data_key) between 1 and 64),
  constraint user_sync_key_pattern check (data_key ~ '^bepviet_[a-z0-9_]+$'),
  constraint user_sync_value_len check (octet_length(value) <= 2097152)
);

alter table public.user_sync drop constraint if exists user_sync_key_pattern;
alter table public.user_sync add constraint user_sync_key_pattern check (data_key ~ '^bepviet_[a-z0-9_]+$');
alter table public.user_sync drop constraint if exists user_sync_value_len;
alter table public.user_sync add constraint user_sync_value_len check (octet_length(value) <= 2097152);

-- 2) Bật Row Level Security: chỉ chủ tài khoản đọc/ghi hàng của mình.
alter table public.user_sync enable row level security;
alter table public.user_sync force row level security;

drop policy if exists "user_sync_select_own" on public.user_sync;
create policy "user_sync_select_own"
  on public.user_sync for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "user_sync_insert_own" on public.user_sync;
create policy "user_sync_insert_own"
  on public.user_sync for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "user_sync_update_own" on public.user_sync;
create policy "user_sync_update_own"
  on public.user_sync for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_sync_delete_own" on public.user_sync;
create policy "user_sync_delete_own"
  on public.user_sync for delete
  to authenticated
  using (auth.uid() = user_id);

revoke all on public.user_sync from anon;
grant select, insert, update, delete on public.user_sync to authenticated;

-- 3) Máy chủ tự đóng dấu thời gian, không tin đồng hồ trình duyệt.
create or replace function public.user_sync_touch()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists user_sync_touch on public.user_sync;
create trigger user_sync_touch
  before insert or update on public.user_sync
  for each row execute function public.user_sync_touch();

-- 4) Máy chủ tự kiểm ô đồng ý và xác nhận từ đủ 16 tuổi khi tạo tài khoản.
--    Ứng dụng gửi kèm consent_version + consent_at + age_confirmed_16_plus trong user_metadata lúc đăng ký
--    (không lưu ngày sinh thô vào cơ sở dữ liệu).
--    Nếu sau này bật đăng nhập Google/Facebook, cần thêm metadata cho luồng OAuth
--    hoặc nới điều kiện dưới đây, nếu không việc tạo tài khoản OAuth sẽ bị chặn.
create or replace function public.require_consent_on_signup()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  if coalesce(new.raw_user_meta_data ->> 'consent_version', '') = '' then
    raise exception 'CONSENT_REQUIRED: thiếu consent_version khi đăng ký';
  end if;
  if coalesce(new.raw_user_meta_data ->> 'age_confirmed_16_plus', '') <> 'true' then
    raise exception 'AGE_REQUIRED: cần xác nhận đủ 16 tuổi khi đăng ký';
  end if;
  return new;
end;
$$;

drop trigger if exists require_consent_on_signup on auth.users;
create trigger require_consent_on_signup
  before insert on auth.users
  for each row execute function public.require_consent_on_signup();

-- 5) Quyền xóa: xóa tài khoản đăng nhập + toàn bộ dữ liệu đồng bộ.
--    Hàm chạy với quyền chủ sở hữu (security definer) và chỉ nhận chính chủ.
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  current_uid uuid := auth.uid();
begin
  if current_uid is null then
    raise exception 'NOT_AUTHENTICATED: cần đăng nhập';
  end if;
  delete from auth.users where id = current_uid;
end;
$$;

revoke all on function public.delete_own_account() from public;
revoke all on function public.delete_own_account() from anon;
grant execute on function public.delete_own_account() to authenticated;

-- 5b) Hạn mức phân tích ảnh AI bền vững giữa các serverless instance cho tài khoản đăng nhập.
create table if not exists public.vision_rate_limits (
  user_id uuid not null references auth.users (id) on delete cascade,
  window_day date not null,
  daily_count integer not null default 0 check (daily_count >= 0),
  minute_bucket bigint not null default 0,
  burst_count integer not null default 0 check (burst_count >= 0),
  primary key (user_id, window_day)
);

alter table public.vision_rate_limits enable row level security;
alter table public.vision_rate_limits force row level security;
revoke all on public.vision_rate_limits from public, anon, authenticated;

create or replace function public.consume_vision_quota(p_daily_limit integer default 20, p_burst_limit integer default 5)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_day date := (v_now at time zone 'UTC')::date;
  v_bucket bigint := floor(extract(epoch from v_now) / 60)::bigint;
  v_daily integer := least(greatest(coalesce(p_daily_limit, 20), 1), 200);
  v_burst integer := least(greatest(coalesce(p_burst_limit, 5), 1), 60);
  v_row public.vision_rate_limits%rowtype;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  delete from public.vision_rate_limits where user_id = v_uid and window_day < v_day - 2;
  insert into public.vision_rate_limits (user_id, window_day, daily_count, minute_bucket, burst_count)
  values (v_uid, v_day, 0, v_bucket, 0)
  on conflict (user_id, window_day) do nothing;

  select * into v_row from public.vision_rate_limits
  where user_id = v_uid and window_day = v_day for update;

  if v_row.minute_bucket <> v_bucket then
    v_row.minute_bucket := v_bucket;
    v_row.burst_count := 0;
  end if;

  if v_row.burst_count >= v_burst then
    return jsonb_build_object('allowed', false, 'reason', 'burst', 'remaining', greatest(0, v_daily - v_row.daily_count), 'retryAfterSec', 60);
  end if;
  if v_row.daily_count >= v_daily then
    return jsonb_build_object('allowed', false, 'reason', 'daily', 'remaining', 0, 'retryAfterSec', 3600);
  end if;

  update public.vision_rate_limits
  set daily_count = v_row.daily_count + 1,
      minute_bucket = v_row.minute_bucket,
      burst_count = v_row.burst_count + 1
  where user_id = v_uid and window_day = v_day;

  return jsonb_build_object('allowed', true, 'remaining', greatest(0, v_daily - v_row.daily_count - 1), 'retryAfterSec', 0);
end;
$$;

revoke all on function public.consume_vision_quota(integer, integer) from public, anon;
grant execute on function public.consume_vision_quota(integer, integer) to authenticated;

-- 6) Cấp quyền quản trị (chỉ làm trong dashboard/SQL, không làm từ trình duyệt).
--    Thay email, chạy một lần, sau đó tài khoản đăng xuất rồi đăng nhập lại:
-- update auth.users
-- set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"super_admin"}'::jsonb
-- where email = 'email-cua-ban@example.com';
--
-- Vai trò hợp lệ: super_admin, admin, user (mặc định user).
-- Ứng dụng đọc vai trò từ app_metadata do máy chủ ký, không đọc từ dữ liệu đồng bộ.
