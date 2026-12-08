-- Resolve the authenticated app profile and its active state in one
-- server-only lookup, so suspended users are denied before any app DB context
-- is established without adding a per-request database round trip.
begin;

do $preflight$
begin
  if pg_catalog.to_regclass('public.users') is null then
    raise exception 'ACTIVE_PROFILE_AUTH_SCHEMA_PRECONDITION_FAILED';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'users'
      and column_name in ('id', 'auth_user_id', 'status')
    group by table_schema, table_name
    having pg_catalog.count(*) = 3
  ) then
    raise exception 'ACTIVE_PROFILE_AUTH_SCHEMA_PRECONDITION_FAILED';
  end if;
end;
$preflight$;

create function public.app_auth_profile_status_for_auth_user(p_auth_user_id text)
returns table (app_user_id uuid, is_active boolean)
language sql
stable
security definer
set search_path = ''
set row_security = off
as $function$
  select u.id, (u.status = 'active'::public.user_status)
  from public.users u
  where u.auth_user_id = p_auth_user_id
  limit 1
$function$;

revoke all on function public.app_auth_profile_status_for_auth_user(text)
  from public, anon, authenticated, service_role;
grant execute on function public.app_auth_profile_status_for_auth_user(text)
  to exgarasi_app;

commit;
