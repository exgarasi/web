-- EXGARASI 0039: prevent unverified or conflicting auth identities from claiming profiles.
-- Additive and data-preserving: this replaces only the profile-sync trigger function.
CREATE OR REPLACE FUNCTION public.sync_auth_user_to_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, better_auth
AS $$
DECLARE
  affected_rows integer;
BEGIN
  -- An unverified identity may reserve a profile row, but must not be linked
  -- to an application identity or receive application roles yet.
  IF NEW.email_verified IS NOT TRUE THEN
    INSERT INTO public.users (email, full_name, status, auth_user_id, email_verified_at)
    VALUES (lower(NEW.email), NEW.name, 'active', NULL, NULL)
    ON CONFLICT (email) DO NOTHING;
    RETURN NEW;
  END IF;

  -- A verified identity may link an unclaimed profile or refresh its own link.
  -- Never overwrite a profile already linked to a different auth identity.
  INSERT INTO public.users (email, full_name, status, auth_user_id, email_verified_at)
  VALUES (lower(NEW.email), NEW.name, 'active', NEW.id, now())
  ON CONFLICT (email) DO UPDATE
    SET auth_user_id = EXCLUDED.auth_user_id,
        full_name = EXCLUDED.full_name,
        email_verified_at = COALESCE(public.users.email_verified_at, EXCLUDED.email_verified_at),
        updated_at = now()
    WHERE public.users.auth_user_id IS NULL
       OR public.users.auth_user_id = EXCLUDED.auth_user_id;

  GET DIAGNOSTICS affected_rows = ROW_COUNT;
  IF affected_rows = 0 THEN
    RAISE EXCEPTION USING
      ERRCODE = '23505',
      MESSAGE = 'AUTH_PROFILE_EMAIL_CONFLICT';
  END IF;

  INSERT INTO public.user_roles(user_id, role)
    SELECT id, 'buyer'
    FROM public.users
    WHERE auth_user_id = NEW.id
    ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;
