-- Follow-up to 20261205120000_admin_console.sql (already applied).
-- Postgres grants EXECUTE to PUBLIC when a function is created, and Supabase
-- also grants it to anon and authenticated. Revoking PUBLIC alone leaves the
-- direct anon grant, so anon could call admin_usage_summary.
-- This file only narrows EXECUTE. Policies and table grants stay as they are.

-- admin_probe only reads is_boardlog_admin(), which the signed-in role can call.
-- Invoker avoids a second definer entry point on the exposed API.
create or replace function public.admin_probe()
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select public.is_boardlog_admin();
$$;

revoke execute on function public.is_boardlog_admin() from public, anon, authenticated;
revoke execute on function public.admin_probe() from public, anon, authenticated;
revoke execute on function public.record_usage(text, integer, integer) from public, anon, authenticated;
revoke execute on function public.admin_usage_summary() from public, anon, authenticated;

-- RLS policies run as the caller, and this helper reads auth.users, so it stays
-- security definer in public. Moving it would require replacing those policies.
-- authenticated is the only role that evaluates them.
grant execute on function public.is_boardlog_admin() to authenticated;

-- Called with the admin access token. Not used by anon.
grant execute on function public.admin_probe() to authenticated;
grant execute on function public.admin_usage_summary() to authenticated;

-- The app posts the usage hash with the anon key. It does not open a user session,
-- so authenticated does not get this function.
grant execute on function public.record_usage(text, integer, integer) to anon;
