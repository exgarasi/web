-- EXGARASI category hierarchy (parent -> subcategory)
-- Preserve existing category IDs so existing product references remain valid.
begin;

insert into public.categories (name, slug, vertical, sort_order, is_active)
values
  ('Handphone & Gadget', 'handphone-gadget', 'automotive', 30, true),
  ('Hobi & Collectible', 'hobi-collectible', 'automotive', 40, true),
  ('Part & Aksesori', 'part-aksesori', 'automotive', 50, true)
on conflict (slug) do update set name=excluded.name, vertical=excluded.vertical, sort_order=excluded.sort_order, is_active=true;

update public.categories set name='Mobil', sort_order=10, vertical='automotive', parent_id=null where slug='mobil';
update public.categories set name='Motor', sort_order=20, vertical='automotive', parent_id=null where slug='motor';

update public.categories c set parent_id=p.id, sort_order=10
from public.categories p where p.slug='hobi-collectible' and c.slug='diecast';
update public.categories c set parent_id=p.id, sort_order=20
from public.categories p where p.slug='hobi-collectible' and c.slug='sepeda';
update public.categories c set parent_id=p.id, sort_order=30
from public.categories p where p.slug='hobi-collectible' and c.slug='skuter';

update public.categories c set parent_id=p.id, sort_order=10
from public.categories p where p.slug='part-aksesori' and c.slug='suku-cadang';
update public.categories c set parent_id=p.id, sort_order=20
from public.categories p where p.slug='part-aksesori' and c.slug='aksesori-otomotif';
update public.categories c set parent_id=p.id, sort_order=30
from public.categories p where p.slug='part-aksesori' and c.slug='lifestyle-otomotif';

insert into public.categories (parent_id,name,slug,vertical,sort_order,is_active)
select p.id,v.name,v.slug,'automotive',v.sort_order,true
from public.categories p
cross join (values
 ('Sedan','mobil-sedan',10),('SUV','mobil-suv',20),('MPV','mobil-mpv',30),
 ('Hatchback','mobil-hatchback',40),('Coupe','mobil-coupe',50),('Wagon','mobil-wagon',60),('Pickup','mobil-pickup',70)
) as v(name,slug,sort_order)
where p.slug='mobil'
on conflict (slug) do update set parent_id=excluded.parent_id,name=excluded.name,sort_order=excluded.sort_order,is_active=true;

insert into public.categories (parent_id,name,slug,vertical,sort_order,is_active)
select p.id,v.name,v.slug,'automotive',v.sort_order,true
from public.categories p
cross join (values
 ('Matic','motor-matic',10),('Bebek','motor-bebek',20),('Sport','motor-sport',30),
 ('Naked','motor-naked',40),('Trail','motor-trail',50),('Cruiser','motor-cruiser',60)
) as v(name,slug,sort_order)
where p.slug='motor'
on conflict (slug) do update set parent_id=excluded.parent_id,name=excluded.name,sort_order=excluded.sort_order,is_active=true;

insert into public.categories (parent_id,name,slug,vertical,sort_order,is_active)
select p.id,v.name,v.slug,'automotive',v.sort_order,true
from public.categories p
cross join (values
 ('Smartphone','gadget-smartphone',10),('Tablet','gadget-tablet',20),('Laptop','gadget-laptop',30),
 ('Smartwatch','gadget-smartwatch',40),('Kamera','gadget-kamera',50)
) as v(name,slug,sort_order)
where p.slug='handphone-gadget'
on conflict (slug) do update set parent_id=excluded.parent_id,name=excluded.name,sort_order=excluded.sort_order,is_active=true;

insert into public.categories (parent_id,name,slug,vertical,sort_order,is_active)
select p.id,v.name,v.slug,'automotive',v.sort_order,true
from public.categories p
cross join (values
 ('RC','hobi-rc',20),('Koleksi','hobi-koleksi',40),('Peralatan Olahraga','hobi-peralatan-olahraga',50)
) as v(name,slug,sort_order)
where p.slug='hobi-collectible'
on conflict (slug) do update set parent_id=excluded.parent_id,name=excluded.name,sort_order=excluded.sort_order,is_active=true;

insert into public.categories (parent_id,name,slug,vertical,sort_order,is_active)
select p.id,v.name,v.slug,'automotive',v.sort_order,true
from public.categories p
cross join (values
 ('Mesin','part-mesin',10),('Transmisi','part-transmisi',20),('Velg & Ban','part-velg-ban',30),
 ('Rem','part-rem',40),('Suspensi','part-suspensi',50),('Kelistrikan','part-kelistrikan',60),
 ('Eksterior','part-eksterior',70),('Interior','part-interior',80),('Audio','part-audio',90),('Aksesori','part-aksesori-lainnya',100)
) as v(name,slug,sort_order)
where p.slug='part-aksesori'
on conflict (slug) do update set parent_id=excluded.parent_id,name=excluded.name,sort_order=excluded.sort_order,is_active=true;

commit;
