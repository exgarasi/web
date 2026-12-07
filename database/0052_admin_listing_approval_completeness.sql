-- Forward migration: enforce listing completeness atomically during approval.
-- Requires database/0051_admin_moderator_role.sql to be applied first.
-- SECURITY DEFINER owns the row-lock boundary; apply through managed migrations.
begin;

do $preflight$
declare
  existing_check text;
  expected_check constant text := 'check((role=any(array[''buyer''::text,''seller''::text,''admin''::text,''super_admin''::text,''support''::text,''moderator''::text])))';
begin
  select pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.pg_get_constraintdef(c.oid), '\s+', '', 'g'))
    into existing_check
  from pg_catalog.pg_constraint c
  where c.conrelid = 'public.user_roles'::regclass
    and c.conname = 'user_roles_role_check'
    and c.contype = 'c';

  if existing_check is distinct from expected_check then
    raise exception 'EXPECTED_MODERATOR_ROLE_CHECK_MISMATCH';
  end if;
end;
$preflight$;

create or replace function public.app_admin_review_listing(
  target_listing_id uuid,
  requested_decision text,
  requested_review_note text default null
)
returns table (listing_id uuid, product_id uuid, decision text)
language plpgsql
security definer
set search_path = ''
set row_security = off
as $function$
declare
  listing_row record;
  category_row public.categories%rowtype;
  root_row public.categories%rowtype;
  inventory_row public.inventories%rowtype;
  image_row record;
  image_count integer := 0;
  actor_id uuid := public.app_current_user_id();
begin
  if actor_id is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  if not exists (
    select 1
    from public.users u
    join public.user_roles ur on ur.user_id = u.id
    where u.id = actor_id
      and u.status = 'active'
      and ur.role in ('admin', 'super_admin', 'moderator')
  ) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if requested_decision is null
     or requested_decision not in ('approved', 'rejected')
     or coalesce(pg_catalog.length(pg_catalog.btrim(requested_review_note)), 0) > 1000 then
    raise exception 'INVALID_MODERATION_DECISION' using errcode = '22023';
  end if;
  if requested_decision = 'rejected'
     and coalesce(pg_catalog.length(pg_catalog.btrim(requested_review_note)), 0) < 3 then
    raise exception 'MODERATION_NOTE_REQUIRED' using errcode = '22023';
  end if;

  -- Listing is the serialization point for seller edits, image membership,
  -- and approval. Lock the product/store whose state is read and then changed.
  select l.id, l.product_id, l.store_id, l.status::text as listing_status,
         l.seller_sku, l.title_override, l.condition::text as listing_condition,
         l.price_amount, l.currency::text as listing_currency,
         p.title as product_title, p.category_id, p.moderation_status,
         s.status::text as store_status
    into listing_row
  from public.listings l
  join public.products p on p.id = l.product_id
  join public.stores s on s.id = l.store_id
  where l.id = target_listing_id
  for update of l, p, s;

  if not found then
    raise exception 'LISTING_NOT_FOUND' using errcode = 'P0001';
  end if;
  if listing_row.listing_status not in ('draft', 'pending_review')
     or listing_row.moderation_status not in ('pending', 'pending_review') then
    raise exception 'LISTING_NOT_PENDING' using errcode = 'P0001';
  end if;
  if listing_row.store_status <> 'active' then
    raise exception 'STORE_NOT_ACTIVE' using errcode = 'P0001';
  end if;

  if requested_decision = 'approved' then
    if pg_catalog.length(pg_catalog.btrim(coalesce(listing_row.title_override, listing_row.product_title, ''))) not between 1 and 180
       or pg_catalog.btrim(coalesce(listing_row.seller_sku, '')) !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'
       or listing_row.listing_condition not in ('new', 'used', 'refurbished')
       or listing_row.price_amount <= 0
       or pg_catalog.btrim(listing_row.listing_currency) not in ('IDR', 'USD')
       or listing_row.category_id is null then
      raise exception 'LISTING_APPROVAL_INCOMPLETE' using errcode = 'P0001';
    end if;

    -- Match Buyer visibility: active automotive roots and active direct
    -- children of active automotive roots. Lock category state to prevent a
    -- concurrent deactivation/reparenting during approval.
    select c.* into category_row
    from public.categories c
    where c.id = listing_row.category_id
    for share;
    if not found or not category_row.is_active or category_row.vertical <> 'automotive'
       or (category_row.parent_id is null and category_row.slug not like 'catalog-%') then
      raise exception 'LISTING_APPROVAL_INCOMPLETE' using errcode = 'P0001';
    end if;

    if category_row.parent_id is not null then
      select r.* into root_row
      from public.categories r
      where r.id = category_row.parent_id
      for share;
      if not found
         or root_row.parent_id is not null
         or not root_row.is_active
         or root_row.vertical <> 'automotive'
         or root_row.slug not like 'catalog-%' then
        raise exception 'LISTING_APPROVAL_INCOMPLETE' using errcode = 'P0001';
      end if;
    end if;

    select i.* into inventory_row
    from public.inventories i
    where i.listing_id = target_listing_id
    for update;
    if not found
       or inventory_row.physical_stock < 0
       or inventory_row.physical_stock > 100000
       or inventory_row.reserved_stock < 0
       or inventory_row.reserved_stock > inventory_row.physical_stock then
      raise exception 'LISTING_APPROVAL_INCOMPLETE' using errcode = 'P0001';
    end if;

    -- Prevent edits/removal of saved images while the listing row is locked;
    -- the listing lock also serializes new image inserts through the FK.
    for image_row in
      select li.id, li.object_key
      from public.listing_images li
      where li.listing_id = target_listing_id
      order by li.id
      for share
    loop
      if pg_catalog.length(pg_catalog.btrim(image_row.object_key)) > 0 then
        image_count := image_count + 1;
      end if;
    end loop;
    if image_count = 0 then
      raise exception 'LISTING_IMAGE_REQUIRED' using errcode = 'P0001';
    end if;
  end if;

  update public.products
  set moderation_status = requested_decision,
      updated_at = pg_catalog.now()
  where id = listing_row.product_id;

  update public.listings
  set status = case when requested_decision = 'approved'
                    then 'active'::public.listing_status
                    else 'rejected'::public.listing_status end,
      updated_at = pg_catalog.now()
  where id = target_listing_id;

  insert into public.audit_logs(
    actor_user_id, action, resource_type, resource_id, metadata
  ) values (
    actor_id,
    case when requested_decision = 'approved'
      then 'catalog.listing_approved' else 'catalog.listing_rejected' end,
    'listing',
    target_listing_id,
    pg_catalog.jsonb_build_object(
      'product_id', listing_row.product_id,
      'store_id', listing_row.store_id,
      'review_note', nullif(pg_catalog.btrim(requested_review_note), '')
    )
  );

  return query select target_listing_id, listing_row.product_id, requested_decision;
end;
$function$;

-- Route-level version gate: without this function the app returns a stable
-- 503 and cannot fall back to the old image-only approval contract.
create or replace function public.app_admin_approve_complete_listing(target_listing_id uuid)
returns table (listing_id uuid, product_id uuid, decision text)
language sql
security invoker
set search_path = ''
as $function$
  select * from public.app_admin_review_listing(target_listing_id, 'approved', null::text)
$function$;

revoke all on function public.app_admin_review_listing(uuid, text, text)
  from public, anon, authenticated;
-- Preserve the currently managed service_role grant. It predates this release
-- and removing it could break an external caller not represented in this repo.
grant execute on function public.app_admin_review_listing(uuid, text, text)
  to exgarasi_app;

revoke all on function public.app_admin_approve_complete_listing(uuid)
  from public, anon, authenticated;
grant execute on function public.app_admin_approve_complete_listing(uuid)
  to exgarasi_app;

commit;

