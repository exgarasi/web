-- 0046: normalized vehicle brand master and vehicle taxonomy.
-- Source-only until migration history is reconciled and production target is verified.
begin;
create table if not exists public.brand_catalog_scopes (
  brand_id uuid not null references public.brands(id) on delete cascade,
  scope text not null check (scope in ('vehicle','diecast','spare_part','accessory','lifestyle')),
  created_at timestamptz not null default now(),
  primary key (brand_id, scope)
);
create table if not exists public.brand_vehicle_types (
  brand_id uuid not null references public.brands(id) on delete cascade,
  vehicle_type text not null check (vehicle_type in ('cars','motorcycles','commercial','bicycles','scooters')),
  created_at timestamptz not null default now(),
  primary key (brand_id, vehicle_type)
);
create table if not exists public.vehicle_models (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id),
  vehicle_type text not null check (vehicle_type in ('cars','motorcycles','commercial','bicycles','scooters')),
  name text not null, slug text not null, is_active boolean not null default true,
  created_at timestamptz not null default now(), unique (brand_id, vehicle_type, slug)
);
create table if not exists public.vehicle_generations (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references public.vehicle_models(id) on delete cascade,
  name text not null, year_from smallint, year_to smallint, is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (year_to is null or year_from is null or year_to >= year_from), unique (model_id, name)
);
create table if not exists public.vehicle_variants (
  id uuid primary key default gen_random_uuid(),
  generation_id uuid not null references public.vehicle_generations(id) on delete cascade,
  name text not null, is_active boolean not null default true, created_at timestamptz not null default now(),
  unique (generation_id, name)
);
create index if not exists brand_vehicle_types_type_idx on public.brand_vehicle_types(vehicle_type, brand_id);
create index if not exists vehicle_models_brand_idx on public.vehicle_models(brand_id, vehicle_type, is_active);
create index if not exists vehicle_generations_model_idx on public.vehicle_generations(model_id, is_active);
create index if not exists vehicle_variants_generation_idx on public.vehicle_variants(generation_id, is_active);

-- Shared makes are inserted once; vehicle types are separate many-to-many relations.
with seed(name, slug, country_code, vehicle_type) as (values
 ('Toyota','toyota','JP','cars'),('Toyota','toyota','JP','commercial'),
 ('Honda','honda','JP','cars'),('Honda','honda','JP','motorcycles'),
 ('Suzuki','suzuki','JP','cars'),('Suzuki','suzuki','JP','motorcycles'),
 ('Daihatsu','daihatsu','JP','cars'),('Mitsubishi','mitsubishi','JP','cars'),
 ('Nissan','nissan','JP','cars'),('Mazda','mazda','JP','cars'),('Subaru','subaru','JP','cars'),
 ('Isuzu','isuzu','JP','cars'),('Isuzu','isuzu','JP','commercial'),('Lexus','lexus','JP','cars'),
 ('Hyundai','hyundai','KR','cars'),('Kia','kia','KR','cars'),('Genesis','genesis','KR','cars'),
 ('Wuling','wuling','CN','cars'),('Chery','chery','CN','cars'),('BYD','byd','CN','cars'),
 ('DFSK','dfsk','CN','cars'),('Seres','seres','CN','cars'),('NETA','neta','CN','cars'),
 ('Geely','geely','CN','cars'),('GWM','gwm','CN','cars'),('Jetour','jetour','CN','cars'),
 ('MG','mg','GB','cars'),('VinFast','vinfast','VN','cars'),
 ('Mercedes-Benz','mercedes-benz','DE','cars'),('BMW','bmw','DE','cars'),('Audi','audi','DE','cars'),
 ('Volkswagen','volkswagen','DE','cars'),('Porsche','porsche','DE','cars'),('Volvo','volvo','SE','cars'),
 ('Tesla','tesla','US','cars'),('Ford','ford','US','cars'),('Chevrolet','chevrolet','US','cars'),
 ('Jeep','jeep','US','cars'),('Peugeot','peugeot','FR','cars'),('Renault','renault','FR','cars'),
 ('Ferrari','ferrari','IT','cars'),('Lamborghini','lamborghini','IT','cars'),
 ('Land Rover','land-rover','GB','cars'),('Jaguar','jaguar','GB','cars'),
 ('Yamaha','yamaha','JP','motorcycles'),('Kawasaki','kawasaki','JP','motorcycles'),
 ('TVS','tvs','IN','motorcycles'),('Bajaj','bajaj','IN','motorcycles'),
 ('Royal Enfield','royal-enfield','GB','motorcycles'),('KTM','ktm','AT','motorcycles'),
 ('Husqvarna','husqvarna','SE','motorcycles'),('BMW Motorrad','bmw-motorrad','DE','motorcycles'),
 ('Ducati','ducati','IT','motorcycles'),('Aprilia','aprilia','IT','motorcycles'),
 ('Vespa','vespa','IT','motorcycles'),('Piaggio','piaggio','IT','motorcycles'),
 ('Benelli','benelli','IT','motorcycles'),('Harley-Davidson','harley-davidson','US','motorcycles'),
 ('Triumph','triumph','GB','motorcycles'),('CFMoto','cfmoto','CN','motorcycles'),
 ('QJMotor','qjmotor','CN','motorcycles'),('Kymco','kymco','TW','motorcycles'),
 ('SYM','sym','TW','motorcycles'),('United','united','ID','motorcycles'),
 ('Gesits','gesits','ID','motorcycles'),('Alva','alva','ID','motorcycles'),
 ('Selis','selis','ID','motorcycles'),('Polytron','polytron','ID','motorcycles'),
 ('Hino','hino','JP','commercial'),('Mitsubishi Fuso','mitsubishi-fuso','JP','commercial'),
 ('UD Trucks','ud-trucks','JP','commercial'),('Scania','scania','SE','commercial'),
 ('Volvo Trucks','volvo-trucks','SE','commercial'),('MAN','man','DE','commercial'),
 ('FAW','faw','CN','commercial'),('Foton','foton','CN','commercial'),
 ('Dongfeng','dongfeng','CN','commercial'),('Sinotruk','sinotruk','CN','commercial'),
 ('Tata Motors','tata-motors','IN','commercial'),('Ashok Leyland','ashok-leyland','IN','commercial'),
 ('Esemka','esemka','ID','commercial'),('Pindad','pindad','ID','commercial')
), brand_seed as (
 select distinct on (slug) name, slug, country_code from seed order by slug
)
insert into public.brands(name, slug, country_code)
select name, slug, country_code from brand_seed on conflict (slug) do nothing;

with seed(slug, vehicle_type) as (values
 ('toyota','cars'),('toyota','commercial'),('honda','cars'),('honda','motorcycles'),
 ('suzuki','cars'),('suzuki','motorcycles'),('daihatsu','cars'),('mitsubishi','cars'),
 ('nissan','cars'),('mazda','cars'),('subaru','cars'),('isuzu','cars'),('isuzu','commercial'),
 ('lexus','cars'),('hyundai','cars'),('kia','cars'),('genesis','cars'),('wuling','cars'),
 ('chery','cars'),('byd','cars'),('dfsk','cars'),('seres','cars'),('neta','cars'),('geely','cars'),
 ('gwm','cars'),('jetour','cars'),('mg','cars'),('vinfast','cars'),('mercedes-benz','cars'),
 ('bmw','cars'),('audi','cars'),('volkswagen','cars'),('porsche','cars'),('volvo','cars'),
 ('tesla','cars'),('ford','cars'),('chevrolet','cars'),('jeep','cars'),('peugeot','cars'),
 ('renault','cars'),('ferrari','cars'),('lamborghini','cars'),('land-rover','cars'),('jaguar','cars'),
 ('yamaha','motorcycles'),('kawasaki','motorcycles'),('tvs','motorcycles'),('bajaj','motorcycles'),
 ('royal-enfield','motorcycles'),('ktm','motorcycles'),('husqvarna','motorcycles'),('bmw-motorrad','motorcycles'),
 ('ducati','motorcycles'),('aprilia','motorcycles'),('vespa','motorcycles'),('piaggio','motorcycles'),
 ('benelli','motorcycles'),('harley-davidson','motorcycles'),('triumph','motorcycles'),('cfmoto','motorcycles'),
 ('qjmotor','motorcycles'),('kymco','motorcycles'),('sym','motorcycles'),('united','motorcycles'),
 ('gesits','motorcycles'),('alva','motorcycles'),('selis','motorcycles'),('polytron','motorcycles'),
 ('hino','commercial'),('mitsubishi-fuso','commercial'),('ud-trucks','commercial'),('scania','commercial'),
 ('volvo-trucks','commercial'),('man','commercial'),('faw','commercial'),('foton','commercial'),
 ('dongfeng','commercial'),('sinotruk','commercial'),('tata-motors','commercial'),
 ('ashok-leyland','commercial'),('esemka','commercial'),('pindad','commercial')
)
insert into public.brand_catalog_scopes(brand_id, scope)
select b.id, 'vehicle' from public.brands b join (select distinct slug from seed) s using(slug)
on conflict do nothing;

with seed(slug, vehicle_type) as (values
 ('toyota','cars'),('toyota','commercial'),('honda','cars'),('honda','motorcycles'),
 ('suzuki','cars'),('suzuki','motorcycles'),('daihatsu','cars'),('mitsubishi','cars'),
 ('nissan','cars'),('mazda','cars'),('subaru','cars'),('isuzu','cars'),('isuzu','commercial'),
 ('lexus','cars'),('hyundai','cars'),('kia','cars'),('genesis','cars'),('wuling','cars'),
 ('chery','cars'),('byd','cars'),('dfsk','cars'),('seres','cars'),('neta','cars'),('geely','cars'),
 ('gwm','cars'),('jetour','cars'),('mg','cars'),('vinfast','cars'),('mercedes-benz','cars'),
 ('bmw','cars'),('audi','cars'),('volkswagen','cars'),('porsche','cars'),('volvo','cars'),
 ('tesla','cars'),('ford','cars'),('chevrolet','cars'),('jeep','cars'),('peugeot','cars'),
 ('renault','cars'),('ferrari','cars'),('lamborghini','cars'),('land-rover','cars'),('jaguar','cars'),
 ('yamaha','motorcycles'),('kawasaki','motorcycles'),('tvs','motorcycles'),('bajaj','motorcycles'),
 ('royal-enfield','motorcycles'),('ktm','motorcycles'),('husqvarna','motorcycles'),('bmw-motorrad','motorcycles'),
 ('ducati','motorcycles'),('aprilia','motorcycles'),('vespa','motorcycles'),('piaggio','motorcycles'),
 ('benelli','motorcycles'),('harley-davidson','motorcycles'),('triumph','motorcycles'),('cfmoto','motorcycles'),
 ('qjmotor','motorcycles'),('kymco','motorcycles'),('sym','motorcycles'),('united','motorcycles'),
 ('gesits','motorcycles'),('alva','motorcycles'),('selis','motorcycles'),('polytron','motorcycles'),
 ('hino','commercial'),('mitsubishi-fuso','commercial'),('ud-trucks','commercial'),('scania','commercial'),
 ('volvo-trucks','commercial'),('man','commercial'),('faw','commercial'),('foton','commercial'),
 ('dongfeng','commercial'),('sinotruk','commercial'),('tata-motors','commercial'),
 ('ashok-leyland','commercial'),('esemka','commercial'),('pindad','commercial')
)
insert into public.brand_vehicle_types(brand_id, vehicle_type)
select b.id, s.vehicle_type from public.brands b join seed s using(slug)
on conflict do nothing;

-- The new catalog tables live in the exposed public schema. Restrict them
-- to the server-side application role and require Admin authorization for writes.
alter table public.brand_catalog_scopes enable row level security;
alter table public.brand_vehicle_types enable row level security;
alter table public.vehicle_models enable row level security;
alter table public.vehicle_generations enable row level security;
alter table public.vehicle_variants enable row level security;

revoke all on public.brand_catalog_scopes, public.brand_vehicle_types,
  public.vehicle_models, public.vehicle_generations, public.vehicle_variants
  from public, anon, authenticated;
grant select, insert, update, delete on public.brand_catalog_scopes,
  public.brand_vehicle_types, public.vehicle_models,
  public.vehicle_generations, public.vehicle_variants to exgarasi_app;

create policy brand_catalog_scopes_app_read on public.brand_catalog_scopes
  for select to exgarasi_app using (true);
create policy brand_catalog_scopes_admin_insert on public.brand_catalog_scopes
  for insert to exgarasi_app with check (public.app_is_admin());
create policy brand_catalog_scopes_admin_update on public.brand_catalog_scopes
  for update to exgarasi_app using (public.app_is_admin())
  with check (public.app_is_admin());
create policy brand_catalog_scopes_admin_delete on public.brand_catalog_scopes
  for delete to exgarasi_app using (public.app_is_admin());

create policy brand_vehicle_types_app_read on public.brand_vehicle_types
  for select to exgarasi_app using (true);
create policy brand_vehicle_types_admin_insert on public.brand_vehicle_types
  for insert to exgarasi_app with check (public.app_is_admin());
create policy brand_vehicle_types_admin_update on public.brand_vehicle_types
  for update to exgarasi_app using (public.app_is_admin())
  with check (public.app_is_admin());
create policy brand_vehicle_types_admin_delete on public.brand_vehicle_types
  for delete to exgarasi_app using (public.app_is_admin());

create policy vehicle_models_app_read on public.vehicle_models
  for select to exgarasi_app using (true);
create policy vehicle_models_admin_insert on public.vehicle_models
  for insert to exgarasi_app with check (public.app_is_admin());
create policy vehicle_models_admin_update on public.vehicle_models
  for update to exgarasi_app using (public.app_is_admin())
  with check (public.app_is_admin());
create policy vehicle_models_admin_delete on public.vehicle_models
  for delete to exgarasi_app using (public.app_is_admin());

create policy vehicle_generations_app_read on public.vehicle_generations
  for select to exgarasi_app using (true);
create policy vehicle_generations_admin_insert on public.vehicle_generations
  for insert to exgarasi_app with check (public.app_is_admin());
create policy vehicle_generations_admin_update on public.vehicle_generations
  for update to exgarasi_app using (public.app_is_admin())
  with check (public.app_is_admin());
create policy vehicle_generations_admin_delete on public.vehicle_generations
  for delete to exgarasi_app using (public.app_is_admin());

create policy vehicle_variants_app_read on public.vehicle_variants
  for select to exgarasi_app using (true);
create policy vehicle_variants_admin_insert on public.vehicle_variants
  for insert to exgarasi_app with check (public.app_is_admin());
create policy vehicle_variants_admin_update on public.vehicle_variants
  for update to exgarasi_app using (public.app_is_admin())
  with check (public.app_is_admin());
create policy vehicle_variants_admin_delete on public.vehicle_variants
  for delete to exgarasi_app using (public.app_is_admin());

-- brands already has public read access; writes remain Admin-only.
grant insert, update on public.brands to exgarasi_app;
create policy brands_vehicle_admin_insert on public.brands
  for insert to exgarasi_app with check (public.app_is_admin());
create policy brands_vehicle_admin_update on public.brands
  for update to exgarasi_app using (public.app_is_admin())
  with check (public.app_is_admin());

commit;
