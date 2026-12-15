-- Daily server photo-scan counter (D-062).
-- The Vercel function sends an HMAC, never a raw user id or IP.
-- PostgREST exposes public, so the increment function lives here, but only
-- service_role may execute it. The table has RLS and no policies, and the
-- Data API roles lose their grants, including service_role.

create table public.scan_quota (
  subject_hash text not null check (subject_hash ~ '^[0-9a-f]{64}$'),
  day date not null,
  used integer not null check (used >= 0),
  primary key (subject_hash, day)
);

alter table public.scan_quota enable row level security;

revoke all on table public.scan_quota from public, anon, authenticated, service_role;

create or replace function public.scan_quota_today()
returns date
language sql
stable
security invoker
set search_path = pg_catalog
as $$
  select (clock_timestamp() at time zone 'Asia/Seoul')::date;
$$;

create or replace function public.consume_scan_quota(p_subject_hash text)
returns integer
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  today date := public.scan_quota_today();
  next_used integer;
begin
  if p_subject_hash is null or p_subject_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid subject' using errcode = '22023';
  end if;

  insert into public.scan_quota as quota (subject_hash, day, used)
  values (p_subject_hash, today, 1)
  on conflict (subject_hash, day)
  do update set used = quota.used + 1
  returning used into next_used;

  -- Next call drops rows older than two Seoul days, so a quiet table does not keep hashes forever.
  delete from public.scan_quota where day < today - 2;
  return next_used;
end;
$$;

revoke all on function public.scan_quota_today() from public, anon, authenticated;
revoke all on function public.consume_scan_quota(text) from public, anon, authenticated;

grant execute on function public.scan_quota_today() to service_role;
grant execute on function public.consume_scan_quota(text) to service_role;
