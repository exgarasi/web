-- EXGARASI 0044: introduce six catalog roots and a non-destructive legacy mapping.
-- Source-only until migration history reconciliation and explicit release approval.
-- This migration deliberately does NOT reparent, rename, deactivate, or delete legacy
-- categories. Vehicle category IDs/slugs/verticals remain intact for existing RPCs.
begin;

-- Six new catalog roots. "Diecast" uses a distinct slug because the legacy
-- category already owns slug "diecast"; its legacy row remains untouched.
insert into public.categories (name, slug, vertical, sort_order, is_active)
values
  ('Diecast', 'catalog-diecast', 'automotive', 10, true),
  ('Spare Parts', 'catalog-spare-parts', 'automotive', 20, true),
  ('Aksesori Otomotif', 'catalog-aksesori-otomotif', 'automotive', 30, true),
  ('RC & Hobby', 'catalog-rc-hobby', 'automotive', 40, true),
  ('Apparel & Lifestyle', 'catalog-apparel-lifestyle', 'automotive', 50, true),
  ('Lainnya', 'catalog-lainnya', 'automotive', 60, true)
on conflict (slug) do nothing;

create table if not exists public.category_legacy_mappings (
  legacy_category_id uuid primary key
    references public.categories(id) on update restrict on delete restrict,
  target_main_category_id uuid
    references public.categories(id) on update restrict on delete restrict,
  product_type_key text not null,
  mapping_kind text not null
    check (mapping_kind in ('catalog_product_type','legacy_vehicle','legacy_group')),
  created_at timestamptz not null default now(),
  constraint category_legacy_mapping_target_kind_check check (
    (mapping_kind = 'legacy_vehicle' and target_main_category_id is null)
    or (mapping_kind <> 'legacy_vehicle' and target_main_category_id is not null)
  )
);

comment on table public.category_legacy_mappings is
  'Non-destructive mapping from existing category IDs to the six catalog roots. Vehicle rows are explicitly marked legacy_vehicle and remain on the legacy vehicle flow.';

-- All 42 currently existing legacy category slugs are explicitly accounted for.
-- Mobil/Motor and their body/vehicle types, Sepeda and Skuter remain on the
-- vehicle flow. No vehicle category is reclassified as an ordinary catalog item.
with mapping(legacy_slug, target_slug, product_type_key, mapping_kind) as (
  values
    ('mobil', null, 'mobil', 'legacy_vehicle'),
    ('motor', null, 'motor', 'legacy_vehicle'),
    ('mobil-sedan', null, 'sedan', 'legacy_vehicle'),
    ('mobil-suv', null, 'suv', 'legacy_vehicle'),
    ('mobil-mpv', null, 'mpv', 'legacy_vehicle'),
    ('mobil-hatchback', null, 'hatchback', 'legacy_vehicle'),
    ('mobil-coupe', null, 'coupe', 'legacy_vehicle'),
    ('mobil-wagon', null, 'wagon', 'legacy_vehicle'),
    ('mobil-pickup', null, 'pickup', 'legacy_vehicle'),
    ('motor-matic', null, 'matic', 'legacy_vehicle'),
    ('motor-bebek', null, 'bebek', 'legacy_vehicle'),
    ('motor-sport', null, 'sport', 'legacy_vehicle'),
    ('motor-naked', null, 'naked', 'legacy_vehicle'),
    ('motor-trail', null, 'trail', 'legacy_vehicle'),
    ('motor-cruiser', null, 'cruiser', 'legacy_vehicle'),
    ('sepeda', null, 'sepeda', 'legacy_vehicle'),
    ('skuter', null, 'skuter', 'legacy_vehicle'),

    ('diecast', 'catalog-diecast', 'diecast', 'catalog_product_type'),
    ('hobi-collectible', 'catalog-rc-hobby', 'legacy_group', 'legacy_group'),
    ('hobi-rc', 'catalog-rc-hobby', 'rc', 'catalog_product_type'),
    ('hobi-koleksi', 'catalog-rc-hobby', 'koleksi', 'catalog_product_type'),
    ('hobi-peralatan-olahraga', 'catalog-rc-hobby', 'peralatan-olahraga', 'catalog_product_type'),

    ('part-aksesori', 'catalog-spare-parts', 'part-aksesori', 'legacy_group'),
    ('part-mesin', 'catalog-spare-parts', 'mesin', 'catalog_product_type'),
    ('suku-cadang', 'catalog-spare-parts', 'suku-cadang', 'catalog_product_type'),
    ('part-transmisi', 'catalog-spare-parts', 'transmisi', 'catalog_product_type'),
    ('part-velg-ban', 'catalog-spare-parts', 'velg-ban', 'catalog_product_type'),
    ('part-rem', 'catalog-spare-parts', 'rem', 'catalog_product_type'),
    ('part-suspensi', 'catalog-spare-parts', 'suspensi', 'catalog_product_type'),
    ('part-kelistrikan', 'catalog-spare-parts', 'kelistrikan', 'catalog_product_type'),

    ('aksesori-otomotif', 'catalog-aksesori-otomotif', 'aksesori-otomotif', 'catalog_product_type'),
    ('part-eksterior', 'catalog-aksesori-otomotif', 'eksterior', 'catalog_product_type'),
    ('part-interior', 'catalog-aksesori-otomotif', 'interior', 'catalog_product_type'),
    ('part-audio', 'catalog-aksesori-otomotif', 'audio', 'catalog_product_type'),
    ('part-aksesori-lainnya', 'catalog-aksesori-otomotif', 'aksesori-lainnya', 'catalog_product_type'),

    ('lifestyle-otomotif', 'catalog-apparel-lifestyle', 'lifestyle-otomotif', 'catalog_product_type'),

    ('handphone-gadget', 'catalog-lainnya', 'handphone-gadget', 'legacy_group'),
    ('gadget-smartphone', 'catalog-lainnya', 'smartphone', 'catalog_product_type'),
    ('gadget-tablet', 'catalog-lainnya', 'tablet', 'catalog_product_type'),
    ('gadget-laptop', 'catalog-lainnya', 'laptop', 'catalog_product_type'),
    ('gadget-smartwatch', 'catalog-lainnya', 'smartwatch', 'catalog_product_type'),
    ('gadget-kamera', 'catalog-lainnya', 'kamera', 'catalog_product_type')
)
insert into public.category_legacy_mappings
  (legacy_category_id, target_main_category_id, product_type_key, mapping_kind)
select legacy.id, target.id, mapping.product_type_key, mapping.mapping_kind
from mapping
join public.categories legacy on legacy.slug = mapping.legacy_slug
left join public.categories target on target.slug = mapping.target_slug
on conflict (legacy_category_id) do nothing;

-- Fail closed if the deployed schema is missing any of the expected legacy
-- slugs, or if any mapping row could not be linked to its intended new root.
do $validation$
declare
  expected_count integer := 42;
  actual_count integer;
  missing_slugs text;
  missing_targets text;
begin
  select count(*) into actual_count from public.category_legacy_mappings;
  select string_agg(v.slug, ', ' order by v.slug) into missing_slugs
    from (values
      ('mobil'),('motor'),('mobil-sedan'),('mobil-suv'),('mobil-mpv'),
      ('mobil-hatchback'),('mobil-coupe'),('mobil-wagon'),('mobil-pickup'),
      ('motor-matic'),('motor-bebek'),('motor-sport'),('motor-naked'),
      ('motor-trail'),('motor-cruiser'),('sepeda'),('skuter'),('diecast'),
      ('hobi-collectible'),('hobi-rc'),('hobi-koleksi'),('hobi-peralatan-olahraga'),
      ('part-aksesori'),('part-mesin'),('suku-cadang'),('part-transmisi'),
      ('part-velg-ban'),('part-rem'),('part-suspensi'),('part-kelistrikan'),
      ('aksesori-otomotif'),('part-eksterior'),('part-interior'),('part-audio'),
      ('part-aksesori-lainnya'),('lifestyle-otomotif'),('handphone-gadget'),
      ('gadget-smartphone'),('gadget-tablet'),('gadget-laptop'),
      ('gadget-smartwatch'),('gadget-kamera')
    ) as v(slug)
    where not exists (
      select 1 from public.categories c
      join public.category_legacy_mappings m on m.legacy_category_id = c.id
      where c.slug = v.slug
    );
  if missing_slugs is not null or actual_count < expected_count then
    raise exception 'CATEGORY_LEGACY_MAPPING_INCOMPLETE: %', coalesce(missing_slugs, 'mapping count mismatch');
  end if;

  select string_agg(m.product_type_key, ', ' order by m.product_type_key)
    into missing_targets
  from public.category_legacy_mappings m
  where m.mapping_kind <> 'legacy_vehicle'
    and m.target_main_category_id is null;
  if missing_targets is not null then
    raise exception 'CATEGORY_MAPPING_TARGET_MISSING: %', missing_targets;
  end if;
end;
$validation$;

alter table public.category_legacy_mappings enable row level security;
revoke all on public.category_legacy_mappings from public, anon, authenticated, service_role;
grant select on public.category_legacy_mappings to exgarasi_app;
drop policy if exists category_legacy_mappings_app_read on public.category_legacy_mappings;
create policy category_legacy_mappings_app_read
  on public.category_legacy_mappings
  for select to exgarasi_app
  using (true);

-- Compatibility guard: do not replace or alter vehicle RPCs here. Confirm the
-- existing RPC signature remains present before this source migration is eligible.
do $rpc_guard$
begin
  if to_regprocedure(
    'public.create_seller_vehicle_listing(uuid,text,text,text,text,text,bigint,text,integer,jsonb)'
  ) is null then
    raise exception 'VEHICLE_LISTING_RPC_MISSING';
  end if;
end;
$rpc_guard$;

commit;
