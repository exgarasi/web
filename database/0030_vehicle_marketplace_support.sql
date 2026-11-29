-- EXGARASI: support complete vehicle listings in the automotive marketplace.
-- Apply through the normal migration process; do not run manually against production.

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_product_type_check;

ALTER TABLE public.products
  ADD CONSTRAINT products_product_type_check
  CHECK (product_type IN ('vehicle','diecast','parts','accessory','lifestyle','other'));

INSERT INTO public.categories (name, slug, vertical, sort_order, is_active)
VALUES
  ('Mobil', 'mobil', 'automotive', 10, true),
  ('Motor', 'motor', 'automotive', 20, true),
  ('Kendaraan lainnya', 'kendaraan-lainnya', 'automotive', 30, true)
ON CONFLICT (slug) DO UPDATE
SET name = EXCLUDED.name,
    vertical = EXCLUDED.vertical,
    sort_order = EXCLUDED.sort_order,
    is_active = true;

COMMENT ON COLUMN public.products.attributes IS
  'Category-specific JSON attributes. Vehicle keys: make, model, year, variant, mileage_km, transmission, fuel_type, engine_capacity_cc, body_type, location_city, document_status, negotiable.';

COMMENT ON COLUMN public.listings.attributes IS
  'Listing-specific JSON attributes; vehicle listing details may override product attributes.';
