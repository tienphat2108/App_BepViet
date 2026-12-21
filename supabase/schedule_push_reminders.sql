begin;

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net;
create extension if not exists supabase_vault;

revoke all on table vault.decrypted_secrets, net.http_request_queue from public, anon, authenticated;

-- Tương tự schedule_daily_recipes.sql: đọc URL và khóa bí mật từ Supabase Vault ở thời điểm chạy,
-- không để lộ CRON_SECRET trong bảng cron.job.
create or replace function public.dispatch_push_reminders()
returns bigint
language plpgsql security definer
set search_path = pg_catalog
as $$
declare
  v_url text;
  v_secret text;
  v_request_id bigint;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'bepviet_project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'bepviet_push_cron_secret';
  if v_url is null or v_url !~ '^https://[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.supabase\.co/?$'
    or v_secret is null or char_length(v_secret) < 32 or v_secret ~ '[[:cntrl:]]' then
    raise exception 'PUSH_REMINDERS_CONFIG_ERROR';
  end if;
  select net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/send-push-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  ) into v_request_id;
  return v_request_id;
end;
$$;

revoke all on function public.dispatch_push_reminders() from public, anon, authenticated, service_role;

do $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'bepviet_project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'bepviet_push_cron_secret';
  if v_url is null or v_url !~ '^https://[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.supabase\.co/?$'
    or v_secret is null or char_length(v_secret) < 32 or v_secret ~ '[[:cntrl:]]' then
    raise exception 'PUSH_REMINDERS_CONFIG_ERROR';
  end if;
  perform cron.schedule('bepviet-push-reminders', '*/15 * * * *', 'select public.dispatch_push_reminders();');
end;
$$;

commit;
