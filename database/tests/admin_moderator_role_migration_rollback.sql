-- Disposable non-production regression for database/0051_admin_moderator_role.sql.
-- Applies the proposed constraint inside a transaction, proves Moderator is
-- accepted and Finance remains rejected, then rolls back all DDL and data.
-- Requires the foundation public.users and public.user_roles tables.
-- Never run against EXGARASI-dev or Production.
BEGIN;

DO $preflight$
DECLARE
  existing_check text;
  expected_check constant text := 'check((role=any(array[''buyer''::text,''seller''::text,''admin''::text,''super_admin''::text,''support''::text])))';
BEGIN
  SELECT pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.pg_get_constraintdef(c.oid), '\s+', '', 'g'))
    INTO existing_check
  FROM pg_catalog.pg_constraint c
  WHERE c.conrelid = 'public.user_roles'::regclass
    AND c.conname = 'user_roles_role_check'
    AND c.contype = 'c';

  IF existing_check IS DISTINCT FROM expected_check THEN
    RAISE EXCEPTION 'EXPECTED_USER_ROLES_ROLE_CHECK_MISMATCH';
  END IF;
END;
$preflight$;

ALTER TABLE public.user_roles
  DROP CONSTRAINT user_roles_role_check;

ALTER TABLE public.user_roles
  ADD CONSTRAINT user_roles_role_check
  CHECK (role IN ('buyer','seller','admin','super_admin','support','moderator'));

DO $test$
DECLARE
  test_user_id uuid := gen_random_uuid();
BEGIN
  INSERT INTO public.users (id, email, full_name, status)
  VALUES (test_user_id, test_user_id::text || '@moderator-role-test.invalid', 'Moderator role QA', 'active');

  INSERT INTO public.user_roles (user_id, role)
  VALUES (test_user_id, 'moderator');

  BEGIN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (test_user_id, 'finance');
    RAISE EXCEPTION 'TEST_FINANCE_ROLE_SHOULD_REMAIN_REJECTED' USING ERRCODE = 'P0002';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END;
$test$;

ROLLBACK;

