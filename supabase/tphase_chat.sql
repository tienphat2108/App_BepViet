-- One row per account, independent of photo analysis. No chat content.
create table if not exists public.tphase_chat_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  day_utc date not null,
  day_count integer not null,
  minute_utc bigint not null,
  minute_count integer not null
);
alter table public.tphase_chat_limits enable row level security;
revoke all on public.tphase_chat_limits from public, anon, authenticated;

create or replace function public.consume_tphase_quota()
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
declare
  uid uuid := auth.uid();
  stamp timestamptz := clock_timestamp();
  today date := (stamp at time zone 'UTC')::date;
  bucket bigint := floor(extract(epoch from stamp) / 60);
begin
  if uid is null or not exists (
    select 1 from auth.users where id = uid and not is_anonymous and deleted_at is null
  ) then
    raise insufficient_privilege;
  end if;
  insert into public.tphase_chat_limits as q values (uid, today, 1, bucket, 1)
  on conflict (user_id) do update set
    day_utc = today, day_count = case when q.day_utc = today then q.day_count + 1 else 1 end,
    minute_utc = bucket, minute_count = case when q.minute_utc = bucket then q.minute_count + 1 else 1 end
  where (q.day_utc <> today or q.day_count < 20)
    and (q.minute_utc <> bucket or q.minute_count < 3);
  return found;
end;
$$;
revoke all on function public.consume_tphase_quota() from public, anon;
grant execute on function public.consume_tphase_quota() to authenticated;
