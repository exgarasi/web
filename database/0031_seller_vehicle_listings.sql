-- EXGARASI migration 0031: safe seller vehicle listing creation.
-- Seller submissions are always draft + pending moderation; they cannot self-publish.
CREATE OR REPLACE FUNCTION public.create_seller_vehicle_listing(
  p_store_id uuid,
  p_product_type text,
  p_category_slug text,
  p_title text,
  p_description text,
  p_condition text,
  p_price_amount bigint,
  p_currency text,
  p_stock integer,
  p_attributes jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user_id uuid;
  v_category_id uuid;
  v_product_id uuid;
  v_listing_id uuid;
  v_slug text;
  v_sku text;
BEGIN
  v_user_id := public.app_current_user_id();
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'UNAUTHENTICATED'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = v_user_id AND role IN ('seller','admin','super_admin')
  ) THEN RAISE EXCEPTION 'SELLER_ROLE_REQUIRED'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.stores s
    WHERE s.id = p_store_id AND s.status = 'active'
      AND (s.owner_user_id = v_user_id OR EXISTS (
        SELECT 1 FROM public.store_members sm
        WHERE sm.store_id = s.id AND sm.user_id = v_user_id
          AND sm.member_role IN ('owner','manager','catalog')
      ))
  ) THEN RAISE EXCEPTION 'ACTIVE_STORE_ACCESS_REQUIRED'; END IF;

  IF p_product_type NOT IN ('cars','motorcycles','bicycles','scooters') THEN
    RAISE EXCEPTION 'INVALID_VEHICLE_TYPE';
  END IF;
  IF p_condition NOT IN ('new','used','refurbished') THEN RAISE EXCEPTION 'INVALID_CONDITION'; END IF;
  IF p_currency NOT IN ('IDR','USD') OR p_price_amount <= 0 OR p_stock < 1 THEN
    RAISE EXCEPTION 'INVALID_PRICE_OR_STOCK';
  END IF;
  IF length(trim(p_title)) < 5 OR length(trim(p_title)) > 160 THEN RAISE EXCEPTION 'INVALID_TITLE'; END IF;
  IF p_attributes IS NULL OR jsonb_typeof(p_attributes) <> 'object' THEN RAISE EXCEPTION 'INVALID_ATTRIBUTES'; END IF;

  SELECT id INTO v_category_id
  FROM public.categories
  WHERE slug = p_category_slug AND is_active = true AND vertical = 'automotive'
  LIMIT 1;
  IF v_category_id IS NULL THEN RAISE EXCEPTION 'CATEGORY_NOT_FOUND'; END IF;

  v_product_id := gen_random_uuid();
  v_listing_id := gen_random_uuid();
  v_slug := trim(both '-' from regexp_replace(lower(trim(p_title)), '[^a-z0-9]+', '-', 'g'))
    || '-' || substr(replace(v_product_id::text, '-', ''), 1, 8);
  v_sku := 'EXGV-' || upper(substr(replace(v_listing_id::text, '-', ''), 1, 10));

  INSERT INTO public.products(
    id, category_id, title, slug, description, product_type, attributes, moderation_status
  ) VALUES (
    v_product_id, v_category_id, trim(p_title), v_slug,
    nullif(trim(coalesce(p_description,'')),''), p_product_type,
    p_attributes, 'pending'
  );

  INSERT INTO public.listings(
    id, store_id, product_id, seller_sku, title_override, description_override,
    condition, price_amount, currency, status, attributes
  ) VALUES (
    v_listing_id, p_store_id, v_product_id, v_sku, trim(p_title),
    nullif(trim(coalesce(p_description,'')),''), p_condition::public.product_condition,
    p_price_amount, p_currency, 'draft', p_attributes
  );

  INSERT INTO public.inventories(listing_id, physical_stock, reserved_stock)
  VALUES (v_listing_id, p_stock, 0)
  ON CONFLICT (listing_id) DO UPDATE
    SET physical_stock = EXCLUDED.physical_stock,
        updated_at = now();

  RETURN v_listing_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_seller_vehicle_listing(uuid,text,text,text,text,text,bigint,text,integer,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_seller_vehicle_listing(uuid,text,text,text,text,text,bigint,text,integer,jsonb) TO exgarasi_app;
