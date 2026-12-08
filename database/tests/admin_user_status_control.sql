-- Isolated regression for database/0053_admin_user_status_control.sql.
-- Run only against a disposable database with the repository schema installed.
-- Every fixture change is rolled back; never run this file in Production.
begin;

do $test$
declare
  admin_id uuid := pg_catalog.gen_random_uuid();
  super_admin_id uuid := pg_catalog.gen_random_uuid();
  customer_id uuid := pg_catalog.gen_random_uuid();
  buyer_id uuid := pg_catalog.gen_random_uuid();
  privileged_id uuid := pg_catalog.gen_random_uuid();
  resulting_status text;
  audit_count integer;
begin
  insert into public.users (id, email, full_name, status)
  values
    (admin_id, admin_id::text || '@status-test.invalid', 'Status Test Admin', 'active'),
    (super_admin_id, super_admin_id::text || '@status-test.invalid', 'Status Test Super Admin', 'active'),
    (customer_id, customer_id::text || '@status-test.invalid', 'Status Test Customer', 'active'),
    (buyer_id, buyer_id::text || '@status-test.invalid', 'Status Test Buyer', 'active'),
    (privileged_id, privileged_id::text || '@status-test.invalid', 'Status Test Privileged', 'suspended');
  insert into public.user_roles (user_id, role)
  values
    (admin_id, 'admin'),
    (super_admin_id, 'super_admin'),
    (customer_id, 'buyer'),
    (buyer_id, 'buyer'),
    (privileged_id, 'admin');

  perform pg_catalog.set_config('app.user_id', admin_id::text, true);
  select public.app_admin_set_user_status(customer_id, 'suspended') into resulting_status;
  if resulting_status <> 'suspended' or not exists (
    select 1 from public.users where id = customer_id and status = 'suspended'
  ) then
    raise exception 'TEST_CUSTOMER_SUSPEND_FAILED';
  end if;
  select count(*)::integer into audit_count from public.audit_logs
  where actor_user_id = admin_id and resource_id = customer_id
    and action = 'admin.customer_status_changed'
    and metadata = pg_catalog.jsonb_build_object('previous_status', 'active'::text, 'status', 'suspended'::text);
  if audit_count <> 1 then raise exception 'TEST_CUSTOMER_SUSPEND_AUDIT_MISSING'; end if;

  -- Repeating the same transition is idempotent and does not duplicate audit.
  perform public.app_admin_set_user_status(customer_id, 'suspended');
  select count(*)::integer into audit_count from public.audit_logs
  where actor_user_id = admin_id and resource_id = customer_id
    and action = 'admin.customer_status_changed';
  if audit_count <> 1 then raise exception 'TEST_IDEMPOTENT_AUDIT_DUPLICATED'; end if;

  select public.app_admin_set_user_status(customer_id, 'active') into resulting_status;
  if resulting_status <> 'active' or not exists (
    select 1 from public.users where id = customer_id and status = 'active'
  ) then
    raise exception 'TEST_CUSTOMER_RESTORE_FAILED';
  end if;
  select count(*)::integer into audit_count from public.audit_logs
  where actor_user_id = admin_id and resource_id = customer_id
    and action = 'admin.customer_status_changed';
  if audit_count <> 2 then raise exception 'TEST_CUSTOMER_RESTORE_AUDIT_MISSING'; end if;

  begin
    perform public.app_admin_set_user_status(admin_id, 'suspended');
    raise exception 'TEST_EXPECTED_SELF_STATUS_REJECTION' using errcode = 'P0002';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'SELF_STATUS_CHANGE' then raise; end if;
  end;

  begin
    perform public.app_admin_set_user_status(privileged_id, 'suspended');
    raise exception 'TEST_EXPECTED_PRIVILEGED_SUSPENSION_REJECTION' using errcode = 'P0002';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'PRIVILEGED_ACCOUNT' then raise; end if;
  end;

  perform pg_catalog.set_config('app.user_id', super_admin_id::text, true);
  begin
    perform public.app_admin_set_user_status(privileged_id, 'suspended');
    raise exception 'TEST_EXPECTED_SUPER_ADMIN_PRIVILEGED_SUSPENSION_REJECTION' using errcode = 'P0002';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'PRIVILEGED_ACCOUNT_SUSPENSION_BLOCKED' then raise; end if;
  end;
  if not exists (
    select 1 from public.users where id = privileged_id and status = 'suspended'
  ) then
    raise exception 'TEST_PRIVILEGED_SUSPENSION_MUTATED_STATUS';
  end if;
  select count(*)::integer into audit_count from public.audit_logs
  where resource_id = privileged_id and action = 'admin.customer_status_changed';
  if audit_count <> 0 then
    raise exception 'TEST_PRIVILEGED_SUSPENSION_AUDITED_DENIED_CHANGE';
  end if;
  select public.app_admin_set_user_status(privileged_id, 'active') into resulting_status;
  if resulting_status <> 'active' or not exists (
    select 1 from public.users where id = privileged_id and status = 'active'
  ) then raise exception 'TEST_SUPER_ADMIN_PRIVILEGED_RESTORE_FAILED'; end if;

  perform pg_catalog.set_config('app.user_id', buyer_id::text, true);
  begin
    perform public.app_admin_set_user_status(customer_id, 'suspended');
    raise exception 'TEST_EXPECTED_UNAUTHORIZED_STATUS_REJECTION' using errcode = 'P0002';
  exception when insufficient_privilege then
    if sqlerrm <> 'FORBIDDEN' then raise; end if;
  end;

  begin
    perform public.app_admin_set_user_status(customer_id, 'deleted');
    raise exception 'TEST_EXPECTED_INVALID_STATUS_REJECTION' using errcode = 'P0002';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'INVALID_USER_STATUS' then raise; end if;
  end;
end;
$test$;

rollback;

