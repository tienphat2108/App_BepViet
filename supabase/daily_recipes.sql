begin;

create or replace function public.world_dish_title_key(p_title text)
returns text
language sql immutable strict
set search_path = pg_catalog
as $$
  select lower(btrim(regexp_replace(normalize(p_title, NFKC), '[[:space:]]+', ' ', 'g')));
$$;

create table if not exists public.world_dishes (
  source_id text primary key check (source_id ~ '^[0-9]+$'),
  title_key text not null unique,
  meal jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review jsonb,
  imported_at timestamptz not null default clock_timestamp(),
  reviewed_at timestamptz,
  import_day date generated always as ((imported_at at time zone 'Asia/Ho_Chi_Minh')::date) stored,
  daily_slot smallint not null check (daily_slot between 1 and 3),
  unique (import_day, daily_slot),
  constraint world_dishes_identity check (coalesce(
    jsonb_typeof(meal) = 'object'
    and jsonb_typeof(meal -> 'idMeal') = 'string'
    and meal ->> 'idMeal' = source_id
    and jsonb_typeof(meal -> 'strMeal') = 'string'
    and char_length(meal ->> 'strMeal') between 1 and 200
    and title_key = public.world_dish_title_key(meal ->> 'strMeal')
    and char_length(title_key) > 0, false)),
  constraint world_dishes_review_state check (
    (status = 'pending' and review is null and reviewed_at is null)
    or (status = 'approved' and review is not null and reviewed_at is not null)
    or (status = 'rejected' and review is null and reviewed_at is not null)
  )
);

-- Chỉ mục kết hợp giúp phân trang keyset và đồng bộ tăng dần không quét toàn bảng khi kho món tăng lớn.
create index if not exists world_dishes_approved_feed_idx
  on public.world_dishes (imported_at desc, source_id desc)
  where status = 'approved';

create index if not exists world_dishes_approved_reviewed_idx
  on public.world_dishes (reviewed_at desc)
  where status = 'approved';

create index if not exists world_dishes_status_imported_idx
  on public.world_dishes (status, imported_at desc, source_id);

create table if not exists public.world_dish_runs (
  run_date date primary key,
  started_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'success', 'error')),
  added_count integer not null default 0 check (added_count between 0 and 3),
  error_code text
);

-- Separate storage keeps lease tokens out of administrator catalogue queries.
create table if not exists public.world_dish_run_leases (
  run_date date primary key references public.world_dish_runs(run_date),
  lease_id uuid,
  expires_at timestamptz,
  attempt_count integer not null default 0 check (attempt_count between 0 and 3)
);

alter table public.world_dishes enable row level security;
alter table public.world_dishes force row level security;
alter table public.world_dish_runs enable row level security;
alter table public.world_dish_runs force row level security;
alter table public.world_dish_run_leases enable row level security;
alter table public.world_dish_run_leases force row level security;

create or replace function public.is_world_dish_admin()
returns boolean
language sql stable security definer
set search_path = pg_catalog
as $$
  select exists (
    select 1 from auth.users u
    where u.id = auth.uid()
      and u.raw_app_meta_data ->> 'role' in ('admin', 'super_admin')
  );
$$;

revoke all on public.world_dishes, public.world_dish_runs, public.world_dish_run_leases from public, anon, authenticated;
grant select on public.world_dishes to anon, authenticated;
grant select on public.world_dish_runs to authenticated;
grant select, insert, update, delete on public.world_dishes, public.world_dish_runs, public.world_dish_run_leases to service_role;

revoke all on function public.world_dish_title_key(text) from public, anon, authenticated;
grant execute on function public.world_dish_title_key(text) to service_role;
revoke all on function public.is_world_dish_admin() from public, anon, authenticated;
grant execute on function public.is_world_dish_admin() to anon, authenticated, service_role;

drop policy if exists world_dishes_read on public.world_dishes;
create policy world_dishes_read on public.world_dishes for select to anon, authenticated
  using (status = 'approved' or public.is_world_dish_admin());
drop policy if exists world_dish_runs_read on public.world_dish_runs;
create policy world_dish_runs_read on public.world_dish_runs for select to authenticated
  using (public.is_world_dish_admin());

create or replace function public.review_world_dish(p_source_id text, p_status text, p_review jsonb default null)
returns void
language plpgsql security definer
set search_path = pg_catalog
as $$
declare
  v_status text;
  v_review jsonb := '{}'::jsonb;
  v_key text;
  v_number numeric;
  v_reference text;
begin
  if not public.is_world_dish_admin() then
    raise exception 'FORBIDDEN';
  end if;
  if p_status is null or p_status not in ('approved', 'rejected') then
    raise exception 'INVALID_STATUS';
  end if;
  select d.status into v_status from public.world_dishes d
    where d.source_id = p_source_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_status <> 'pending' then
    raise exception 'ALREADY_REVIEWED';
  end if;
  if p_status = 'approved' then
    if jsonb_typeof(p_review) is distinct from 'object' then
      raise exception 'INVALID_REVIEW';
    end if;
    foreach v_key in array array['calories', 'protein', 'carbs', 'fat', 'servings', 'prepTimeMinutes', 'cookTimeMinutes'] loop
      if jsonb_typeof(p_review -> v_key) is distinct from 'number' then
        raise exception 'INVALID_REVIEW';
      end if;
      v_number := (p_review ->> v_key)::numeric;
      if v_number::text in ('NaN', 'Infinity', '-Infinity') then
        raise exception 'INVALID_REVIEW';
      end if;
      if (v_key = 'calories' and (v_number <= 0 or v_number > 5000))
        or (v_key in ('protein', 'carbs', 'fat') and (v_number < 0 or v_number > 1000))
        or (v_key = 'servings' and (v_number <> trunc(v_number) or v_number < 1 or v_number > 50))
        or (v_key in ('prepTimeMinutes', 'cookTimeMinutes') and (v_number <> trunc(v_number) or v_number < 0 or v_number > 1440)) then
        raise exception 'INVALID_REVIEW';
      end if;
      v_review := v_review || jsonb_build_object(v_key, v_number);
    end loop;
    if (v_review ->> 'prepTimeMinutes')::numeric + (v_review ->> 'cookTimeMinutes')::numeric <= 0
      or jsonb_typeof(p_review -> 'nutritionReference') is distinct from 'string' then
      raise exception 'INVALID_REVIEW';
    end if;
    v_reference := regexp_replace(p_review ->> 'nutritionReference', '^[[:space:]]+|[[:space:]]+$', '', 'g');
    if v_reference is null or char_length(v_reference) not between 1 and 1000 then
      raise exception 'INVALID_REVIEW';
    end if;
    v_review := v_review || jsonb_build_object('nutritionReference', v_reference);
  else
    v_review := null;
  end if;
  update public.world_dishes set status = p_status, review = v_review, reviewed_at = clock_timestamp()
    where source_id = p_source_id;
end;
$$;

create or replace function public.acquire_world_dish_run()
returns jsonb
language plpgsql security definer
set search_path = pg_catalog
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_day date := (v_now at time zone 'Asia/Ho_Chi_Minh')::date;
  v_run public.world_dish_runs%rowtype;
  v_lease public.world_dish_run_leases%rowtype;
  v_count integer;
begin
  insert into public.world_dish_runs(run_date, started_at) values (v_day, v_now) on conflict do nothing;
  select * into v_run from public.world_dish_runs where run_date = v_day for update;
  insert into public.world_dish_run_leases(run_date) values (v_day) on conflict do nothing;
  select * into v_lease from public.world_dish_run_leases where run_date = v_day for update;
  v_now := clock_timestamp();
  if v_day <> (v_now at time zone 'Asia/Ho_Chi_Minh')::date then
    raise exception 'STALE_LEASE';
  end if;
  select count(*) into v_count from public.world_dishes where import_day = v_day;
  v_count := greatest(v_run.added_count, v_count);
  if v_run.status = 'success' or v_count >= 3 then
    update public.world_dish_runs set status = 'success', added_count = v_count,
      finished_at = coalesce(finished_at, v_now), error_code = null where run_date = v_day;
    return jsonb_build_object('status', 'success', 'added_count', v_count);
  end if;
  if v_run.status = 'running' and v_lease.expires_at > v_now then
    return jsonb_build_object('status', 'running', 'added_count', v_count);
  end if;
  if v_lease.attempt_count >= 3 then
    update public.world_dish_runs set status = 'error', finished_at = v_now,
      error_code = 'RETRY_EXHAUSTED' where run_date = v_day;
    return jsonb_build_object('status', 'error', 'added_count', v_count, 'error_code', 'RETRY_EXHAUSTED');
  end if;
  v_lease.lease_id := gen_random_uuid();
  update public.world_dish_run_leases set lease_id = v_lease.lease_id,
    expires_at = v_now + interval '5 minutes', attempt_count = attempt_count + 1 where run_date = v_day;
  update public.world_dish_runs set status = 'running', started_at = v_now, finished_at = null,
    added_count = v_count, error_code = null where run_date = v_day;
  return jsonb_build_object('status', 'acquired', 'run_date', v_day, 'lease_id', v_lease.lease_id,
    'remaining_count', 3 - v_count, 'added_count', v_count);
end;
$$;

create or replace function public.finish_world_dish_run(
  p_run_date date, p_lease_id uuid, p_candidates jsonb default '[]'::jsonb, p_error_code text default null
)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog
as $$
declare
  v_now timestamptz;
  v_run public.world_dish_runs%rowtype;
  v_lease public.world_dish_run_leases%rowtype;
  v_candidate jsonb;
  v_meal jsonb;
  v_title text;
  v_source text;
  v_slot smallint;
  v_inserted integer := 0;
  v_affected integer;
  v_count integer;
  v_remaining integer;
  v_status text;
begin
  select * into v_run from public.world_dish_runs where run_date = p_run_date for update;
  if not found then
    raise exception 'STALE_LEASE';
  end if;
  select * into v_lease from public.world_dish_run_leases where run_date = p_run_date for update;
  v_now := clock_timestamp();
  if v_run.status <> 'running' or p_lease_id is null or v_lease.lease_id is distinct from p_lease_id
    or v_lease.expires_at is null or v_lease.expires_at <= v_now
    or p_run_date <> (v_now at time zone 'Asia/Ho_Chi_Minh')::date then
    raise exception 'STALE_LEASE';
  end if;
  if jsonb_typeof(p_candidates) is distinct from 'array' then
    raise exception 'INVALID_CANDIDATES';
  end if;
  if jsonb_array_length(p_candidates) > 12 then
    raise exception 'INVALID_CANDIDATES';
  end if;
  if p_error_code is not null and p_error_code not in (
    'UPSTREAM_ERROR', 'UPSTREAM_TIMEOUT', 'INVALID_UPSTREAM', 'NO_VALID_CANDIDATES',
    'TIME_BUDGET_EXCEEDED', 'DATABASE_ERROR', 'INTERNAL_ERROR'
  ) then
    raise exception 'INVALID_ERROR_CODE';
  end if;
  select count(*) into v_count from public.world_dishes where import_day = p_run_date;
  v_count := greatest(v_run.added_count, v_count);
  v_remaining := 3 - v_count;
  for v_candidate in select value from jsonb_array_elements(p_candidates) loop
    exit when v_inserted >= v_remaining;
    v_meal := v_candidate -> 'meal';
    v_source := v_candidate ->> 'source_id';
    v_title := public.world_dish_title_key(v_meal ->> 'strMeal');
    if not coalesce(jsonb_typeof(v_candidate) = 'object' and jsonb_typeof(v_candidate -> 'source_id') = 'string'
      and v_source ~ '^[0-9]+$' and jsonb_typeof(v_meal) = 'object'
      and jsonb_typeof(v_meal -> 'idMeal') = 'string' and v_meal ->> 'idMeal' = v_source
      and jsonb_typeof(v_meal -> 'strMeal') = 'string' and char_length(v_meal ->> 'strMeal') between 1 and 200
      and char_length(v_title) > 0, false) then
      raise exception 'INVALID_CANDIDATES';
    end if;
    select s::smallint into v_slot from generate_series(1, 3) s
      where not exists (select 1 from public.world_dishes d where d.import_day = p_run_date and d.daily_slot = s)
      order by s limit 1;
    exit when v_slot is null;
    insert into public.world_dishes(source_id, title_key, meal, imported_at, daily_slot)
      values (v_source, v_title, v_meal, v_now, v_slot) on conflict do nothing;
    get diagnostics v_affected = row_count;
    v_inserted := v_inserted + v_affected;
  end loop;
  select count(*) into v_count from public.world_dishes where import_day = p_run_date;
  v_count := greatest(v_run.added_count + v_inserted, v_count);
  v_status := case when v_count > 0 or p_error_code is null then 'success' else 'error' end;
  update public.world_dish_runs set status = v_status, finished_at = clock_timestamp(), added_count = v_count,
    error_code = case when v_status = 'error' then p_error_code else null end where run_date = p_run_date;
  update public.world_dish_run_leases set lease_id = null, expires_at = null where run_date = p_run_date;
  return jsonb_build_object('status', v_status, 'added_count', v_count,
    'error_code', case when v_status = 'error' then p_error_code else null end);
end;
$$;

revoke all on function public.review_world_dish(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.review_world_dish(text, text, jsonb) to authenticated;
revoke all on function public.acquire_world_dish_run() from public, anon, authenticated;
revoke all on function public.finish_world_dish_run(date, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.acquire_world_dish_run() to service_role;
grant execute on function public.finish_world_dish_run(date, uuid, jsonb, text) to service_role;

commit;
