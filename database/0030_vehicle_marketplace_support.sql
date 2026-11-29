-- EXGARASI migration 0030: add vehicle categories without narrowing existing product types.
-- Existing production product_type values include cars, motorcycles, bicycles, scooters,
-- parts, diecast, accessory, lifestyle and other. Preserve all of them.
ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_product_type_check;

ALTER TABLE public.products
  ADD CONSTRAINT products_product_type_check
  CHECK (product_type IN (
    'cars','motorcycles','bicycles','scooters',
    'parts','diecast','accessory','lifestyle','other'
  ));

INSERT INTO public.categories (name, slug, vertical, sort_order, is_active)
VALUES
  ('Mobil', 'mobil', 'automotive', 5, true),
  ('Motor', 'motor', 'automotive', 6, true),
  ('Sepeda', 'sepeda', 'automotive', 7, true),
  ('Skuter', 'skuter', 'automotive', 8, true),
  ('Diecast', 'diecast', 'automotive', 10, true),
  ('Suku Cadang', 'suku-cadang', 'automotive', 20, true),
  ('Aksesori Otomotif', 'aksesori-otomotif', 'automotive', 30, true),
  ('Lifestyle Otomotif', 'lifestyle-otomotif', 'automotive', 40, true)
ON CONFLICT (slug) DO UPDATE
SET name = EXCLUDED.name,
    vertical = EXCLUDED.vertical,
    sort_order = EXCLUDED.sort_order,
    is_active = true;

COMMENT ON COLUMN public.products.attributes IS
  'Category-specific JSON attributes. Vehicle keys: make, model, year, variant, mileage_km, transmission, fuel_type, engine_capacity_cc, body_type, location_city, document_status, negotiable.';

COMMENT ON COLUMN public.listings.attributes IS
  'Listing-specific JSON attributes; listing details may override product attributes.';
