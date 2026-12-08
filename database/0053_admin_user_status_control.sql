-- Narrow, audited Admin account status control without table-wide UPDATE grants.
begin;

do $preflight$
begin
  if pg_catalog.to_regprocedure('public.app_current_user_id()') is null
     or pg_catalog.to_regclass('public.users') is null
     or pg_catalog.to_regclass('public.user_roles') is null
     or pg_catalog.to_regclass('public.audit_logs') is null then
    raise exception 'ADMIN_USER_STATUS_SCHEMA_PRECONDITION_FAILED';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'users'
      and column_name in ('id', 'status', 'updated_at')
    group by table_schema, table_name
    having pg_catalog.count(*) = 3
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'audit_logs'
      and column_name in ('actor_user_id', 'action', 'resource_type', 'resource_id', 'metadata')
    group by table_schema, table_name
    having pg_catalog.count(*) = 5
  ) then
    raise exception 'ADMIN_USER_STATUS_SCHEMA_PRECONDITION_FAILED';
  end if;
end;
$preflight$;

create or replace function public.app_admin_set_user_status(
  target_user_id uuid,
  requested_status text
)
returns text
language plpgsql
security definer
set search_path = ''
set row_security = off
as $function$
declare
  actor_id uuid := public.app_current_user_id();
  actor_role text;
  target_row record;
  target_is_privileged boolean := false;
begin
  if actor_id is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if target_user_id is null or requested_status is null
     or requested_status not in ('active', 'suspended') then
    raise exception 'INVALID_USER_STATUS' using errcode = 'P0001';
  end if;

  -- Lock the active admin role through the transaction so it cannot be
  -- revoked between authorization and the audited status change.
  select ur.role into actor_role
  from public.users u
  join public.user_roles ur on ur.user_id = u.id
  where u.id = actor_id
    and u.status = 'active'
    and ur.role in ('admin', 'super_admin')
  order by case when ur.role = 'super_admin' then 0 else 1 end
  limit 1
  for share of u, ur;

  if actor_role is null then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if target_user_id = actor_id then
    raise exception 'SELF_STATUS_CHANGE' using errcode = 'P0001';
  end if;

  -- The user row is the serialization point for role assignment and account
  -- changes. Existing privileged-role rows are also locked before checking.
  select u.status::text as current_status
  into target_row
  from public.users u
  where u.id = target_user_id
  for update of u;

  if not found then
    raise exception 'USER_NOT_FOUND' using errcode = 'P0001';
  end if;

  perform 1
  from public.user_roles ur
  where ur.user_id = target_user_id
    and ur.role in ('admin', 'super_admin')
  order by ur.role
  for share;

  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = target_user_id
      and ur.role in ('admin', 'super_admin')
  ) into target_is_privileged;

  if target_is_privileged and actor_role <> 'super_admin' then
    raise exception 'PRIVILEGED_ACCOUNT' using errcode = 'P0001';
  end if;
  if target_is_privileged and requested_status = 'suspended' then
    raise exception 'PRIVILEGED_ACCOUNT_SUSPENSION_BLOCKED' using errcode = 'P0001';
  end if;

  if target_row.current_status = requested_status then
    return target_row.current_status;
  end if;

  update public.users
  set status = requested_status::public.user_status,
      updated_at = pg_catalog.now()
  where id = target_user_id;

  insert into public.audit_logs(
    actor_user_id, action, resource_type, resource_id, metadata
  ) values (
    actor_id,
    'admin.customer_status_changed',
    'user',
    target_user_id,
    pg_catalog.jsonb_build_object(
      'previous_status', target_row.current_status::text,
      'status', requested_status::text
    )
  );

  return requested_status;
end;
$function$;

revoke all on function public.app_admin_set_user_status(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.app_admin_set_user_status(uuid, text)
  to exgarasi_app;

commit;
