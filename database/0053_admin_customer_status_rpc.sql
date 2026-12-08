-- Narrow Admin RPC for customer account status changes.
-- The application role has no UPDATE privilege on users.status; keep that
-- privilege inside this audited SECURITY DEFINER function.
begin;

create function public.app_admin_set_customer_status(
  p_target_user_id uuid,
  p_requested_status text
)
returns table (
  user_id uuid,
  previous_status text,
  new_status text,
  changed boolean
)
language plpgsql
security definer
set search_path = ''
set row_security = off
as $function$
declare
  actor_id uuid := public.app_current_user_id();
  target_is_privileged boolean;
  actor_is_super_admin boolean;
begin
  if actor_id is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  if p_requested_status is null or p_requested_status not in ('active', 'suspended') then
    raise exception 'INVALID_STATUS' using errcode = '22023';
  end if;

  if actor_id = p_target_user_id then
    raise exception 'SELF_CHANGE' using errcode = '22023';
  end if;

  perform 1
  from public.users u
  where u.id = actor_id and u.status = 'active'
  for share;
  if not found then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  perform 1
  from public.user_roles ur
  where ur.user_id = actor_id and ur.role in ('admin', 'super_admin')
  for share;
  if not found then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  actor_is_super_admin := exists (
    select 1
    from public.user_roles ur
    where ur.user_id = actor_id and ur.role = 'super_admin'
  );

  select u.status::text
    into previous_status
  from public.users u
  where u.id = p_target_user_id
  for update;

  if not found then
    raise exception 'USER_NOT_FOUND' using errcode = 'P0002';
  end if;

  select exists (
    select 1
    from public.user_roles ur
    where ur.user_id = p_target_user_id
      and ur.role in ('admin', 'super_admin')
  )
  into target_is_privileged;

  if target_is_privileged and not actor_is_super_admin then
    raise exception 'PRIVILEGED_ACCOUNT' using errcode = '42501';
  end if;

  user_id := p_target_user_id;
  new_status := p_requested_status;
  changed := previous_status is distinct from new_status;

  if changed then
    update public.users
    set status = p_requested_status::public.user_status,
        updated_at = pg_catalog.now()
    where id = p_target_user_id;

    insert into public.audit_logs(
      actor_user_id, action, resource_type, resource_id, metadata
    ) values (
      actor_id,
      'admin.customer_status_changed',
      'user',
      p_target_user_id,
      pg_catalog.jsonb_build_object(
        'previous_status', previous_status::text,
        'status', new_status::text
      )
    );
  end if;

  return next;
end;
$function$;

revoke all on function public.app_admin_set_customer_status(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.app_admin_set_customer_status(uuid, text)
  to exgarasi_app;

commit;
