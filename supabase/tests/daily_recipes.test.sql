begin;

-- Rollback-only fixtures require an isolated local database to avoid touching live imports.
do $$
begin
  if exists (select 1 from public.world_dish_runs where run_date = (clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date)
    or exists (select 1 from public.world_dishes where import_day = (clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date) then
    raise exception 'TEST_REQUIRES_EMPTY_TODAY';
  end if;
  if has_function_privilege('anon', 'public.acquire_world_dish_run()', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.acquire_world_dish_run()', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.finish_world_dish_run(date,uuid,jsonb,text)', 'EXECUTE')
    or has_function_privilege('anon', 'public.review_world_dish(text,text,jsonb)', 'EXECUTE')
    or not has_function_privilege('service_role', 'public.acquire_world_dish_run()', 'EXECUTE') then
    raise exception 'RPC_PRIVILEGES_FAILED';
  end if;
  if has_table_privilege('authenticated', 'public.world_dishes', 'INSERT,UPDATE,DELETE')
    or has_table_privilege('anon', 'public.world_dishes', 'INSERT,UPDATE,DELETE')
    or has_table_privilege('authenticated', 'public.world_dish_runs', 'INSERT,UPDATE,DELETE')
    or has_table_privilege('authenticated', 'public.world_dish_run_leases', 'SELECT') then
    raise exception 'TABLE_PRIVILEGES_FAILED';
  end if;
end;
$$;

savepoint retry_tests;
do $$
declare
  v_run jsonb;
  v_result jsonb;
  v_attempt integer;
begin
  for v_attempt in 1..3 loop
    v_run := public.acquire_world_dish_run();
    if v_run ->> 'status' <> 'acquired' then raise exception 'RETRY_NOT_ACQUIRED'; end if;
    v_result := public.finish_world_dish_run((v_run ->> 'run_date')::date, (v_run ->> 'lease_id')::uuid, '[]', 'UPSTREAM_ERROR');
    if v_result ->> 'status' <> 'error' or v_result ->> 'error_code' <> 'UPSTREAM_ERROR' then raise exception 'FAILURE_NOT_RECORDED'; end if;
  end loop;
  v_run := public.acquire_world_dish_run();
  if v_run ->> 'error_code' <> 'RETRY_EXHAUSTED' then raise exception 'RETRIES_UNBOUNDED'; end if;
end;
$$;
rollback to savepoint retry_tests;

savepoint partial_tests;
do $$
declare
  v_run jsonb := public.acquire_world_dish_run();
  v_result jsonb;
begin
  v_result := public.finish_world_dish_run((v_run ->> 'run_date')::date, (v_run ->> 'lease_id')::uuid,
    '[{"source_id":"99000101","meal":{"idMeal":"99000101","strMeal":"Partial soup"}}]', 'UPSTREAM_TIMEOUT');
  if v_result ->> 'status' <> 'success' or (v_result ->> 'added_count')::integer <> 1 then raise exception 'PARTIAL_IMPORT_FAILED'; end if;
  if public.acquire_world_dish_run() ->> 'status' <> 'success' then raise exception 'PARTIAL_SUCCESS_RETRIED'; end if;
end;
$$;
rollback to savepoint partial_tests;

savepoint duplicate_tests;
do $$
declare
  v_run jsonb := public.acquire_world_dish_run();
  v_result jsonb;
begin
  v_result := public.finish_world_dish_run((v_run ->> 'run_date')::date, (v_run ->> 'lease_id')::uuid,
    '[{"source_id":"99000101","meal":{"idMeal":"99000101","strMeal":"  ＲＩＣＥ Soup "}},
      {"source_id":"99000102","meal":{"idMeal":"99000102","strMeal":"rice   soup"}},
      {"source_id":"99000101","meal":{"idMeal":"99000101","strMeal":"Renamed soup"}}]');
  if (v_result ->> 'added_count')::integer <> 1 then raise exception 'DB_DEDUPLICATION_FAILED'; end if;
end;
$$;
rollback to savepoint duplicate_tests;

create temp table test_daily_lease (value jsonb);
insert into test_daily_lease values (public.acquire_world_dish_run());

do $$
declare
  v_first jsonb := (select value from test_daily_lease);
  v_next jsonb;
  v_result jsonb;
  v_candidates jsonb;
  v_day date := (v_first ->> 'run_date')::date;
begin
  if v_day <> (clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date then raise exception 'WRONG_VIETNAM_DATE'; end if;
  if public.acquire_world_dish_run() ->> 'status' <> 'running' then raise exception 'LEASE_NOT_EXCLUSIVE'; end if;
  begin
    perform public.finish_world_dish_run(v_day, gen_random_uuid(), '[]');
    raise exception 'WRONG_TOKEN_ACCEPTED';
  exception when others then
    if sqlerrm <> 'STALE_LEASE' then raise; end if;
  end;
  update public.world_dish_run_leases set expires_at = clock_timestamp() - interval '1 second' where run_date = v_day;
  begin
    perform public.finish_world_dish_run(v_day, (v_first ->> 'lease_id')::uuid, '[]');
    raise exception 'EXPIRED_TOKEN_ACCEPTED';
  exception when others then
    if sqlerrm <> 'STALE_LEASE' then raise; end if;
  end;
  v_next := public.acquire_world_dish_run();
  if v_next ->> 'status' <> 'acquired' or v_next ->> 'lease_id' = v_first ->> 'lease_id' then raise exception 'CRASH_LEASE_NOT_REPLACED'; end if;
  begin
    perform public.finish_world_dish_run(v_day, (v_first ->> 'lease_id')::uuid, '[]');
    raise exception 'REPLACED_TOKEN_ACCEPTED';
  exception when others then
    if sqlerrm <> 'STALE_LEASE' then raise; end if;
  end;
  select jsonb_agg(jsonb_build_object('source_id', (99000000 + i)::text,
    'meal', jsonb_build_object('idMeal', (99000000 + i)::text, 'strMeal', 'Quota soup ' || i)))
    into v_candidates from generate_series(1, 5) i;
  v_result := public.finish_world_dish_run(v_day, (v_next ->> 'lease_id')::uuid, v_candidates);
  if (v_result ->> 'added_count')::integer <> 3 or (select count(*) from public.world_dishes where import_day = v_day) <> 3 then
    raise exception 'DATABASE_QUOTA_FAILED';
  end if;
  if exists (select 1 from public.world_dishes where status <> 'pending' or review is not null or reviewed_at is not null) then
    raise exception 'IMPORT_BYPASSED_REVIEW';
  end if;
  begin
    perform public.finish_world_dish_run(v_day, (v_next ->> 'lease_id')::uuid, v_candidates);
    raise exception 'LEASE_REPLAY_ACCEPTED';
  exception when others then
    if sqlerrm <> 'STALE_LEASE' then raise; end if;
  end;
  if public.acquire_world_dish_run() ->> 'status' <> 'success' then raise exception 'SUCCESS_NOT_IDEMPOTENT'; end if;
  begin
    insert into public.world_dishes(source_id, title_key, meal, daily_slot)
      values ('99000004', 'fourth soup', '{"idMeal":"99000004","strMeal":"Fourth soup"}', 4);
    raise exception 'DIRECT_QUOTA_BYPASS';
  exception when check_violation then null;
  end;
  begin
    insert into public.world_dishes(source_id, title_key, meal, daily_slot)
      values ('99000004', 'fourth soup', '{"idMeal":"99000004","strMeal":"Fourth soup"}', 3);
    raise exception 'DIRECT_SLOT_REUSE';
  exception when unique_violation then null;
  end;
end;
$$;

insert into auth.users(id, raw_app_meta_data, raw_user_meta_data) values
  ('00000000-0000-4000-8000-000000000011', '{"role":"admin"}', '{"consent_version":"backend-test","age_confirmed_16_plus":true}'),
  ('00000000-0000-4000-8000-000000000012', '{"role":"user"}', '{"consent_version":"backend-test","age_confirmed_16_plus":true,"role":"super_admin"}'),
  ('00000000-0000-4000-8000-000000000013', '{"role":"super_admin"}', '{"consent_version":"backend-test","age_confirmed_16_plus":true}');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000012', true);
set local role authenticated;
do $$
begin
  if public.is_world_dish_admin() or exists (select 1 from public.world_dishes where source_id like '9900000%')
    or exists (select 1 from public.world_dish_runs) then raise exception 'ORDINARY_USER_RLS_FAILED'; end if;
  begin
    perform public.review_world_dish('99000001', 'rejected');
    raise exception 'METADATA_ROLE_SPOOF_ACCEPTED';
  exception when others then
    if sqlerrm <> 'FORBIDDEN' then raise; end if;
  end;
end;
$$;
reset role;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000011', true);
set local role authenticated;
do $$
declare
  v_good jsonb := '{"calories":400,"protein":20,"carbs":50,"fat":10,"servings":2,"prepTimeMinutes":10,"cookTimeMinutes":20,"nutritionReference":"  Verified per-serving reference  ","unexpected":"discard"}';
  v_bad jsonb;
  v_key text;
  v_value jsonb;
begin
  if not public.is_world_dish_admin() or (select count(*) from public.world_dishes where source_id like '9900000%') <> 3
    or not exists (select 1 from public.world_dish_runs) then raise exception 'ADMIN_RLS_FAILED'; end if;
  foreach v_bad in array array[null::jsonb, 'null'::jsonb, '[]'::jsonb, '{}'::jsonb, 'true'::jsonb] loop
    begin
      perform public.review_world_dish('99000001', 'approved', v_bad);
      raise exception 'NULL_REVIEW_ACCEPTED';
    exception when others then
      if sqlerrm <> 'INVALID_REVIEW' then raise; end if;
    end;
  end loop;
  foreach v_key in array array['calories','protein','carbs','fat','servings','prepTimeMinutes','cookTimeMinutes','nutritionReference'] loop
    foreach v_value in array array['null'::jsonb, 'false'::jsonb, '[]'::jsonb, '{}'::jsonb] loop
      begin
        perform public.review_world_dish('99000001', 'approved', jsonb_set(v_good, array[v_key], v_value));
        raise exception 'WRONG_PRIMITIVE_ACCEPTED';
      exception when others then
        if sqlerrm <> 'INVALID_REVIEW' then raise; end if;
      end;
    end loop;
    begin
      perform public.review_world_dish('99000001', 'approved', v_good - v_key);
      raise exception 'MISSING_FIELD_ACCEPTED';
    exception when others then
      if sqlerrm <> 'INVALID_REVIEW' then raise; end if;
    end;
  end loop;
  for v_bad in select value from jsonb_array_elements('[
    {"calories":0},{"calories":5001},{"calories":"400"},{"calories":"NaN"},{"calories":"Infinity"},
    {"protein":-1},{"protein":1001},{"carbs":-1},{"carbs":1001},{"fat":-1},{"fat":1001},
    {"servings":0},{"servings":51},{"servings":1.5},
    {"prepTimeMinutes":-1},{"prepTimeMinutes":1441},{"prepTimeMinutes":1.5},
    {"cookTimeMinutes":-1},{"cookTimeMinutes":1441},{"cookTimeMinutes":1.5},
    {"prepTimeMinutes":0,"cookTimeMinutes":0},{"nutritionReference":"  \n\t  "},{"nutritionReference":100}
  ]'::jsonb) loop
    begin
      perform public.review_world_dish('99000001', 'approved', v_good || v_bad);
      raise exception 'INVALID_RANGE_ACCEPTED';
    exception when others then
      if sqlerrm <> 'INVALID_REVIEW' then raise; end if;
    end;
  end loop;
  begin
    perform public.review_world_dish('99000001', 'approved', v_good || jsonb_build_object('nutritionReference', repeat('x', 1001)));
    raise exception 'LONG_REFERENCE_ACCEPTED';
  exception when others then
    if sqlerrm <> 'INVALID_REVIEW' then raise; end if;
  end;
  perform public.review_world_dish('99000001', 'approved', v_good);
  if (select review ->> 'nutritionReference' from public.world_dishes where source_id = '99000001') <> 'Verified per-serving reference'
    or (select review ? 'unexpected' from public.world_dishes where source_id = '99000001')
    or (select reviewed_at is null from public.world_dishes where source_id = '99000001') then raise exception 'REVIEW_NORMALIZATION_FAILED'; end if;
  begin
    perform public.review_world_dish('99000001', 'rejected');
    raise exception 'SECOND_REVIEW_ACCEPTED';
  exception when others then
    if sqlerrm <> 'ALREADY_REVIEWED' then raise; end if;
  end;
end;
$$;
reset role;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000013', true);
set local role authenticated;
select public.review_world_dish('99000002', 'rejected', '{"ignored":"not persisted"}');
reset role;

do $$
begin
  if not exists (select 1 from public.world_dishes where source_id = '99000002' and status = 'rejected' and review is null and reviewed_at is not null) then
    raise exception 'REJECTION_FAILED';
  end if;
  begin
    insert into public.world_dishes(source_id, title_key, meal, imported_at, daily_slot)
      values ('99000199', 'quota soup 2', '{"idMeal":"99000199","strMeal":"QUOTA SOUP 2"}', clock_timestamp() - interval '1 day', 1);
    raise exception 'REJECTED_TITLE_REIMPORTED';
  exception when unique_violation then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '', true);
set local role anon;
do $$
begin
  if (select count(*) from public.world_dishes where source_id like '9900000%') <> 1 then raise exception 'ANON_RLS_FAILED'; end if;
end;
$$;
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000012', true);
set local role authenticated;
do $$
begin
  if (select count(*) from public.world_dishes where source_id like '9900000%') <> 1 then raise exception 'USER_APPROVED_RLS_FAILED'; end if;
  begin
    update public.world_dishes set status = 'approved' where source_id = '99000003';
    raise exception 'BROWSER_WRITE_ACCEPTED';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

rollback;
