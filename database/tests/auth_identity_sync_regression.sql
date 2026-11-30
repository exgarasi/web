-- Auth identity synchronization integration regression.
-- Safe for Production verification: all fixtures are transaction-scoped and rolled back.
-- Run with a trusted migration/admin connection, never with exgarasi_app.
BEGIN;

DO $$
DECLARE
  suffix text := replace(gen_random_uuid()::text, '-', '');
  unverified_id text;
  verified_id text;
  duplicate_id text;
  owner_auth_id text;
  takeover_id text;
  unverified_email text;
  duplicate_email text;
  takeover_email text;
  profile_id uuid;
  linked_auth_id text;
  role_count integer;
BEGIN
  unverified_id := 'exg-sync-unverified-' || suffix;
  verified_id := 'exg-sync-verified-' || suffix;
  duplicate_id := 'exg-sync-duplicate-' || suffix;
  owner_auth_id := 'exg-sync-owner-' || suffix;
  takeover_id := 'exg-sync-takeover-' || suffix;
  unverified_email := 'sync-unverified-' || suffix || '@example.test';
  duplicate_email := 'sync-duplicate-' || suffix || '@example.test';
  takeover_email := 'sync-takeover-' || suffix || '@example.test';

  -- 1. Unverified registration creates no linked identity and no buyer role.
  INSERT INTO better_auth."user"(id,name,email,email_verified)
  VALUES (unverified_id, 'Unverified Fixture', unverified_email, false);

  SELECT id, auth_user_id INTO profile_id, linked_auth_id
  FROM public.users WHERE email = unverified_email;
  IF profile_id IS NULL OR linked_auth_id IS NOT NULL THEN
    RAISE EXCEPTION 'UNVERIFIED_REGISTRATION_LINKED_PROFILE';
  END IF;
  SELECT count(*) INTO role_count FROM public.user_roles WHERE user_id = profile_id AND role = 'buyer';
  IF role_count <> 0 THEN RAISE EXCEPTION 'UNVERIFIED_REGISTRATION_GRANTED_BUYER_ROLE'; END IF;

  -- 2. Successful email verification links the same identity and grants buyer.
  UPDATE better_auth."user" SET email_verified = true, updated_at = now()
  WHERE id = unverified_id;
  SELECT auth_user_id INTO linked_auth_id FROM public.users WHERE email = unverified_email;
  IF linked_auth_id IS DISTINCT FROM unverified_id THEN
    RAISE EXCEPTION 'VERIFICATION_DID_NOT_LINK_AUTH_IDENTITY';
  END IF;
  SELECT count(*) INTO role_count FROM public.user_roles
  WHERE user_id = profile_id AND role = 'buyer';
  IF role_count <> 1 THEN RAISE EXCEPTION 'VERIFIED_IDENTITY_MISSING_BUYER_ROLE'; END IF;

  -- 3. Existing unclaimed profile with duplicate email is not overwritten
  -- during unverified registration, but may be claimed after verification.
  INSERT INTO public.users(email,full_name,status)
  VALUES (duplicate_email,'Existing Legacy Profile','active');
  INSERT INTO better_auth."user"(id,name,email,email_verified)
  VALUES (duplicate_id,'Duplicate Fixture',duplicate_email,false);
  IF NOT EXISTS (
    SELECT 1 FROM public.users
    WHERE email = duplicate_email
      AND full_name = 'Existing Legacy Profile'
      AND auth_user_id IS NULL
  ) THEN RAISE EXCEPTION 'UNVERIFIED_DUPLICATE_OVERWROTE_EXISTING_PROFILE'; END IF;

  UPDATE better_auth."user" SET email_verified = true, updated_at = now()
  WHERE id = duplicate_id;
  IF NOT EXISTS (
    SELECT 1 FROM public.users
    WHERE email = duplicate_email
      AND full_name = 'Duplicate Fixture'
      AND auth_user_id = duplicate_id
  ) THEN RAISE EXCEPTION 'VERIFIED_DUPLICATE_DID_NOT_CLAIM_UNLINKED_PROFILE'; END IF;

  -- 4. An identity already linked to another auth user cannot be taken over.
  INSERT INTO public.users(email,full_name,status,auth_user_id,email_verified_at)
  VALUES (takeover_email,'Protected Profile','active',owner_auth_id,now());
  BEGIN
    INSERT INTO better_auth."user"(id,name,email,email_verified)
    VALUES (takeover_id,'Attacker Fixture',takeover_email,true);
    RAISE EXCEPTION 'IDENTITY_TAKEOVER_WAS_NOT_REJECTED';
  EXCEPTION WHEN unique_violation THEN
    IF SQLERRM <> 'AUTH_PROFILE_EMAIL_CONFLICT' THEN
      RAISE;
    END IF;
  END;
  SELECT auth_user_id INTO linked_auth_id FROM public.users WHERE email = takeover_email;
  IF linked_auth_id IS DISTINCT FROM owner_auth_id THEN
    RAISE EXCEPTION 'EXISTING_AUTH_IDENTITY_WAS_OVERWRITTEN';
  END IF;

  -- 5. Repeated update from the same verified identity preserves the link.
  UPDATE better_auth."user" SET name = 'Verified Fixture Updated', updated_at = now()
  WHERE id = unverified_id;
  SELECT auth_user_id INTO linked_auth_id FROM public.users WHERE email = unverified_email;
  IF linked_auth_id IS DISTINCT FROM unverified_id THEN
    RAISE EXCEPTION 'SAME_IDENTITY_UPDATE_BROKE_EXISTING_LINK';
  END IF;
END $$;

ROLLBACK;
