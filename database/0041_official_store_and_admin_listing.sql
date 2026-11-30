-- EXGARASI 0041: official store and secure admin listing creation.
begin;

do $seed$
declare
  admin_id uuid;
  official_id uuid;
begin
  select u.id into admin_id
  from public.users u
  join public.user_roles r on r.user_id=u.id
  where u.status='active' and r.role in ('super_admin','admin')
  order by case r.role when 'super_admin' then 0 else 1 end, u.created_at
  limit 1;

  if admin_id is null then
    raise exception 'ACTIVE_ADMIN_REQUIRED_FOR_OFFICIAL_STORE';
  end if;

  insert into public.stores(owner_user_id,slug,name,store_type,status,description,commission_rate_bps,approved_at)
  values(admin_id,'exgarasi-official','EXGARASI Official','official','active',
    'Toko resmi EXGARASI. Produk dikelola langsung oleh tim EXGARASI.',0,now())
  on conflict (slug) do nothing;

  select id into official_id from public.stores
  where slug='exgarasi-official' and store_type='official' and status='active'
    and owner_user_id=admin_id;

  if official_id is null then
    raise exception 'OFFICIAL_STORE_SLUG_CONFLICT';
  end if;

  insert into public.store_members(store_id,user_id,member_role)
  values(official_id,admin_id,'owner')
  on conflict (store_id,user_id) do nothing;
end;
$seed$;

create or replace function public.app_admin_create_official_listing(
  requested_sku text,
  requested_title text,
  requested_description text,
  requested_category_id uuid,
  requested_brand_name text,
  requested_product_type text,
  requested_condition text,
  requested_price bigint,
  requested_currency text,
  requested_stock integer,
  requested_attributes jsonb default '{}'::jsonb
)
returns table(listing_id uuid, product_id uuid, store_id uuid)
language plpgsql
security definer
set search_path = pg_catalog, public
set row_security = off
as $function$
declare
  actor_id uuid := public.app_current_user_id();
  official_id uuid;
  category_ok boolean;
  brand_id uuid;
  new_product_id uuid;
  new_listing_id uuid;
  new_slug text;
  brand_slug text;
begin
  if actor_id is null then raise exception 'UNAUTHENTICATED'; end if;
  if not exists (
    select 1 from public.users u join public.user_roles r on r.user_id=u.id
    where u.id=actor_id and u.status='active' and r.role in ('admin','super_admin')
  ) then raise exception 'FORBIDDEN'; end if;

  if requested_sku is null or requested_sku !~ '^EXGM-H[0-9][A-Z]$' then raise exception 'INVALID_SKU'; end if;
  if requested_title is null or length(btrim(requested_title)) not between 3 and 160 then
    raise exception 'INVALID_TITLE';
  end if;
  if requested_description is not null and length(requested_description)>5000 then
    raise exception 'INVALID_DESCRIPTION';
  end if;
  if requested_condition is null or requested_condition not in ('new','used','refurbished')
     or requested_currency is null or requested_currency not in ('IDR','USD')
     or requested_price is null or requested_price<=0
     or requested_stock is null or requested_stock<0 or requested_stock>100000 then
    raise exception 'INVALID_PRICE_STOCK_OR_CONDITION';
  end if;
  if requested_product_type is null or requested_product_type not in ('diecast','parts','accessory','lifestyle','other') then
    raise exception 'INVALID_PRODUCT_TYPE';
  end if;
  if requested_attributes is null or jsonb_typeof(requested_attributes)<>'object' then
    raise exception 'INVALID_ATTRIBUTES';
  end if;

  select s.id into official_id from public.stores s
  where s.slug='exgarasi-official' and s.store_type='official' and s.status='active'
  for update;
  if official_id is null then raise exception 'OFFICIAL_STORE_NOT_READY'; end if;

  select exists(select 1 from public.categories c
    where c.id=requested_category_id and c.is_active and c.vertical='automotive')
    into category_ok;
  if not category_ok then raise exception 'CATEGORY_NOT_FOUND'; end if;

  if exists(select 1 from public.listings l where l.store_id=official_id and l.seller_sku=requested_sku) then
    raise exception 'SKU_ALREADY_USED';
  end if;

  if nullif(btrim(requested_brand_name),'') is not null then
    brand_slug := trim(both '-' from regexp_replace(lower(btrim(requested_brand_name)),'[^a-z0-9]+','-','g'));
    if brand_slug='' then raise exception 'INVALID_BRAND'; end if;
    insert into public.brands(name,slug)
    values(btrim(requested_brand_name),brand_slug)
    on conflict (slug) do nothing
    returning id into brand_id;
    if brand_id is null then
      select id into brand_id from public.brands where slug=brand_slug;
    end if;
  end if;

  new_slug := trim(both '-' from regexp_replace(lower(btrim(requested_title)),'[^a-z0-9]+','-','g'));
  if new_slug='' then new_slug := 'official-product'; end if;
  new_slug := left(new_slug,110) || '-' || substr(replace(gen_random_uuid()::text,'-',''),1,10);

  insert into public.products(category_id,brand_id,title,slug,description,product_type,attributes,moderation_status)
  values(requested_category_id,brand_id,btrim(requested_title),new_slug,
    nullif(btrim(requested_description),''),requested_product_type,requested_attributes,'pending')
  returning id into new_product_id;

  insert into public.listings(store_id,product_id,seller_sku,title_override,description_override,
    condition,price_amount,currency,status,attributes)
  values(official_id,new_product_id,requested_sku,btrim(requested_title),
    nullif(btrim(requested_description),''),requested_condition::public.product_condition,
    requested_price,requested_currency,'draft',requested_attributes)
  returning id into new_listing_id;

  insert into public.inventories(listing_id,physical_stock,reserved_stock)
  values(new_listing_id,requested_stock,0);

  insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,metadata)
  values(actor_id,'catalog.official_listing_created','listing',new_listing_id,
    jsonb_build_object('product_id',new_product_id,'store_id',official_id,'sku',requested_sku));

  return query select new_listing_id,new_product_id,official_id;
end;
$function$;

revoke all on function public.app_admin_create_official_listing(text,text,text,uuid,text,text,text,bigint,text,integer,jsonb)
  from public,anon,authenticated;
grant execute on function public.app_admin_create_official_listing(text,text,text,uuid,text,text,text,bigint,text,integer,jsonb)
  to exgarasi_app;

commit;
 then raise exception 'INVALID_SKU'; end if;
  if requested_title is null or length(btrim(requested_title)) not between 3 and 160 then
    raise exception 'INVALID_TITLE';
  end if;
  if requested_description is not null and length(requested_description)>5000 then
    raise exception 'INVALID_DESCRIPTION';
  end if;
  if requested_condition not in ('new','used','refurbished')
     or requested_currency not in ('IDR','USD')
     or requested_price is null or requested_price<=0
     or requested_stock is null or requested_stock<0 or requested_stock>100000 then
    raise exception 'INVALID_PRICE_STOCK_OR_CONDITION';
  end if;
  if requested_product_type not in ('diecast','parts','accessory','lifestyle','other') then
    raise exception 'INVALID_PRODUCT_TYPE';
  end if;
  if requested_attributes is null or jsonb_typeof(requested_attributes)<>'object' then
    raise exception 'INVALID_ATTRIBUTES';
  end if;

  select s.id into official_id from public.stores s
  where s.slug='exgarasi-official' and s.store_type='official' and s.status='active'
  for update;
  if official_id is null then raise exception 'OFFICIAL_STORE_NOT_READY'; end if;

  select exists(select 1 from public.categories c
    where c.id=requested_category_id and c.is_active and c.vertical='automotive')
    into category_ok;
  if not category_ok then raise exception 'CATEGORY_NOT_FOUND'; end if;

  if exists(select 1 from public.listings l where l.store_id=official_id and l.seller_sku=requested_sku) then
    raise exception 'SKU_ALREADY_USED';
  end if;

  if nullif(btrim(requested_brand_name),'') is not null then
    brand_slug := trim(both '-' from regexp_replace(lower(btrim(requested_brand_name)),'[^a-z0-9]+','-','g'));
    if brand_slug='' then raise exception 'INVALID_BRAND'; end if;
    insert into public.brands(name,slug)
    values(btrim(requested_brand_name),brand_slug)
    on conflict (slug) do update set name=excluded.name
    returning id into brand_id;
  end if;

  new_slug := trim(both '-' from regexp_replace(lower(btrim(requested_title)),'[^a-z0-9]+','-','g'));
  if new_slug='' then new_slug := 'official-product'; end if;
  new_slug := left(new_slug,110) || '-' || substr(replace(gen_random_uuid()::text,'-',''),1,10);

  insert into public.products(category_id,brand_id,title,slug,description,product_type,attributes,moderation_status)
  values(requested_category_id,brand_id,btrim(requested_title),new_slug,
    nullif(btrim(requested_description),''),requested_product_type,requested_attributes,'pending')
  returning id into new_product_id;

  insert into public.listings(store_id,product_id,seller_sku,title_override,description_override,
    condition,price_amount,currency,status,attributes)
  values(official_id,new_product_id,requested_sku,btrim(requested_title),
    nullif(btrim(requested_description),''),requested_condition::public.product_condition,
    requested_price,requested_currency,'draft',requested_attributes)
  returning id into new_listing_id;

  insert into public.inventories(listing_id,physical_stock,reserved_stock)
  values(new_listing_id,requested_stock,0);

  insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,metadata)
  values(actor_id,'catalog.official_listing_created','listing',new_listing_id,
    jsonb_build_object('product_id',new_product_id,'store_id',official_id,'sku',requested_sku));

  return query select new_listing_id,new_product_id,official_id;
end;
$function$;

revoke all on function public.app_admin_create_official_listing(text,text,text,uuid,text,text,text,bigint,text,integer,jsonb)
  from public,anon,authenticated;
grant execute on function public.app_admin_create_official_listing(text,text,text,uuid,text,text,text,bigint,text,integer,jsonb)
  to exgarasi_app;

commit;
 then raise exception 'INVALID_SKU'; end if;
  if requested_title is null or length(btrim(requested_title)) not between 3 and 160 then
    raise exception 'INVALID_TITLE';
  end if;
  if requested_description is not null and length(requested_description)>5000 then
    raise exception 'INVALID_DESCRIPTION';
  end if;
  if requested_condition is null or requested_condition not in ('new','used','refurbished')
     or requested_currency is null or requested_currency not in ('IDR','USD')
     or requested_price is null or requested_price<=0
     or requested_stock is null or requested_stock<0 or requested_stock>100000 then
    raise exception 'INVALID_PRICE_STOCK_OR_CONDITION';
  end if;
  if requested_product_type is null or requested_product_type not in ('diecast','parts','accessory','lifestyle','other') then
    raise exception 'INVALID_PRODUCT_TYPE';
  end if;
  if requested_attributes is null or jsonb_typeof(requested_attributes)<>'object' then
    raise exception 'INVALID_ATTRIBUTES';
  end if;

  select s.id into official_id from public.stores s
  where s.slug='exgarasi-official' and s.store_type='official' and s.status='active'
  for update;
  if official_id is null then raise exception 'OFFICIAL_STORE_NOT_READY'; end if;

  select exists(select 1 from public.categories c
    where c.id=requested_category_id and c.is_active and c.vertical='automotive')
    into category_ok;
  if not category_ok then raise exception 'CATEGORY_NOT_FOUND'; end if;

  if exists(select 1 from public.listings l where l.store_id=official_id and l.seller_sku=requested_sku) then
    raise exception 'SKU_ALREADY_USED';
  end if;

  if nullif(btrim(requested_brand_name),'') is not null then
    brand_slug := trim(both '-' from regexp_replace(lower(btrim(requested_brand_name)),'[^a-z0-9]+','-','g'));
    if brand_slug='' then raise exception 'INVALID_BRAND'; end if;
    insert into public.brands(name,slug)
    values(btrim(requested_brand_name),brand_slug)
    on conflict (slug) do nothing
    returning id into brand_id;
    if brand_id is null then
      select id into brand_id from public.brands where slug=brand_slug;
    end if;
  end if;

  new_slug := trim(both '-' from regexp_replace(lower(btrim(requested_title)),'[^a-z0-9]+','-','g'));
  if new_slug='' then new_slug := 'official-product'; end if;
  new_slug := left(new_slug,110) || '-' || substr(replace(gen_random_uuid()::text,'-',''),1,10);

  insert into public.products(category_id,brand_id,title,slug,description,product_type,attributes,moderation_status)
  values(requested_category_id,brand_id,btrim(requested_title),new_slug,
    nullif(btrim(requested_description),''),requested_product_type,requested_attributes,'pending')
  returning id into new_product_id;

  insert into public.listings(store_id,product_id,seller_sku,title_override,description_override,
    condition,price_amount,currency,status,attributes)
  values(official_id,new_product_id,requested_sku,btrim(requested_title),
    nullif(btrim(requested_description),''),requested_condition::public.product_condition,
    requested_price,requested_currency,'draft',requested_attributes)
  returning id into new_listing_id;

  insert into public.inventories(listing_id,physical_stock,reserved_stock)
  values(new_listing_id,requested_stock,0);

  insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,metadata)
  values(actor_id,'catalog.official_listing_created','listing',new_listing_id,
    jsonb_build_object('product_id',new_product_id,'store_id',official_id,'sku',requested_sku));

  return query select new_listing_id,new_product_id,official_id;
end;
$function$;

revoke all on function public.app_admin_create_official_listing(text,text,text,uuid,text,text,text,bigint,text,integer,jsonb)
  from public,anon,authenticated;
grant execute on function public.app_admin_create_official_listing(text,text,text,uuid,text,text,text,bigint,text,integer,jsonb)
  to exgarasi_app;

commit;
 then raise exception 'INVALID_SKU'; end if;
  if requested_title is null or length(btrim(requested_title)) not between 3 and 160 then
    raise exception 'INVALID_TITLE';
  end if;
  if requested_description is not null and length(requested_description)>5000 then
    raise exception 'INVALID_DESCRIPTION';
  end if;
  if requested_condition not in ('new','used','refurbished')
     or requested_currency not in ('IDR','USD')
     or requested_price is null or requested_price<=0
     or requested_stock is null or requested_stock<0 or requested_stock>100000 then
    raise exception 'INVALID_PRICE_STOCK_OR_CONDITION';
  end if;
  if requested_product_type not in ('diecast','parts','accessory','lifestyle','other') then
    raise exception 'INVALID_PRODUCT_TYPE';
  end if;
  if requested_attributes is null or jsonb_typeof(requested_attributes)<>'object' then
    raise exception 'INVALID_ATTRIBUTES';
  end if;

  select s.id into official_id from public.stores s
  where s.slug='exgarasi-official' and s.store_type='official' and s.status='active'
  for update;
  if official_id is null then raise exception 'OFFICIAL_STORE_NOT_READY'; end if;

  select exists(select 1 from public.categories c
    where c.id=requested_category_id and c.is_active and c.vertical='automotive')
    into category_ok;
  if not category_ok then raise exception 'CATEGORY_NOT_FOUND'; end if;

  if exists(select 1 from public.listings l where l.store_id=official_id and l.seller_sku=requested_sku) then
    raise exception 'SKU_ALREADY_USED';
  end if;

  if nullif(btrim(requested_brand_name),'') is not null then
    brand_slug := trim(both '-' from regexp_replace(lower(btrim(requested_brand_name)),'[^a-z0-9]+','-','g'));
    if brand_slug='' then raise exception 'INVALID_BRAND'; end if;
    insert into public.brands(name,slug)
    values(btrim(requested_brand_name),brand_slug)
    on conflict (slug) do update set name=excluded.name
    returning id into brand_id;
  end if;

  new_slug := trim(both '-' from regexp_replace(lower(btrim(requested_title)),'[^a-z0-9]+','-','g'));
  if new_slug='' then new_slug := 'official-product'; end if;
  new_slug := left(new_slug,110) || '-' || substr(replace(gen_random_uuid()::text,'-',''),1,10);

  insert into public.products(category_id,brand_id,title,slug,description,product_type,attributes,moderation_status)
  values(requested_category_id,brand_id,btrim(requested_title),new_slug,
    nullif(btrim(requested_description),''),requested_product_type,requested_attributes,'pending')
  returning id into new_product_id;

  insert into public.listings(store_id,product_id,seller_sku,title_override,description_override,
    condition,price_amount,currency,status,attributes)
  values(official_id,new_product_id,requested_sku,btrim(requested_title),
    nullif(btrim(requested_description),''),requested_condition::public.product_condition,
    requested_price,requested_currency,'draft',requested_attributes)
  returning id into new_listing_id;

  insert into public.inventories(listing_id,physical_stock,reserved_stock)
  values(new_listing_id,requested_stock,0);

  insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,metadata)
  values(actor_id,'catalog.official_listing_created','listing',new_listing_id,
    jsonb_build_object('product_id',new_product_id,'store_id',official_id,'sku',requested_sku));

  return query select new_listing_id,new_product_id,official_id;
end;
$function$;

revoke all on function public.app_admin_create_official_listing(text,text,text,uuid,text,text,text,bigint,text,integer,jsonb)
  from public,anon,authenticated;
grant execute on function public.app_admin_create_official_listing(text,text,text,uuid,text,text,text,bigint,text,integer,jsonb)
  to exgarasi_app;

commit;
