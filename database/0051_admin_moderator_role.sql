-- Forward migration: enable only the approved Moderator role.
-- Finance remains deferred. Review the target constraint and run first on an
-- isolated database; do not apply this migration to Production here.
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

COMMIT;
