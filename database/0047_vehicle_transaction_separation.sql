-- EXGARASI 0047: keep vehicle listings out of marketplace cart/checkout.
-- Source-only: apply only after migration reconciliation and explicit release approval.
begin;

-- Preserve the existing checkout implementation and all existing order data.
-- The guarded public function checks the active cart, then delegates unchanged
-- to the original atomic checkout function.
alter function public.create_order_from_cart(uuid, text, text)
  rename to create_order_from_cart_unchecked_0047;

create or replace function public.create_order_from_cart(
  p_address_id uuid,
  p_payment_method text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
set row_security = off
as $function$
declare
  v_user_id uuid := public.app_current_user_id();
  v_existing_order boolean;
  v_has_vehicle boolean;
begin
  if v_user_id is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  -- Preserve retries of orders that were already created before this guard.
  select exists (
    select 1 from public.orders o
    where o.buyer_user_id = v_user_id
      and o.idempotency_key = p_idempotency_key
  ) into v_existing_order;

  if not v_existing_order then
    select exists (
      select 1
      from public.carts c
      join public.cart_items ci on ci.cart_id = c.id
      join public.listings l on l.id = ci.listing_id
      join public.products p on p.id = l.product_id
      where c.user_id = v_user_id
        and c.status = 'active'
        and p.product_type in ('cars', 'motorcycles', 'bicycles', 'scooters')
    ) into v_has_vehicle;

    if v_has_vehicle then
      raise exception 'VEHICLE_NOT_PURCHASABLE';
    end if;
  end if;

  return public.create_order_from_cart_unchecked_0047(
    p_address_id, p_payment_method, p_idempotency_key
  );
end;
$function$;

-- New cart writes for vehicles are rejected at database level as well.
-- Existing cart rows are deliberately left untouched so buyers can remove
-- them themselves; historical orders and their snapshots remain unchanged.
create or replace function public.prevent_vehicle_cart_item()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
set row_security = off
as $function$
declare
  v_product_type text;
begin
  select p.product_type into v_product_type
  from public.listings l
  join public.products p on p.id = l.product_id
  where l.id = new.listing_id;

  if v_product_type in ('cars', 'motorcycles', 'bicycles', 'scooters') then
    raise exception 'VEHICLE_NOT_PURCHASABLE';
  end if;

  return new;
end;
$function$;

drop trigger if exists cart_items_prevent_vehicle on public.cart_items;
create trigger cart_items_prevent_vehicle
before insert or update of listing_id on public.cart_items
for each row execute function public.prevent_vehicle_cart_item();

revoke all on function public.create_order_from_cart(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.create_order_from_cart(uuid, text, text)
  to exgarasi_app;

-- The renamed function is an internal implementation detail; only the
-- guarded wrapper remains executable by the runtime application role.
revoke all on function public.create_order_from_cart_unchecked_0047(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.create_order_from_cart_unchecked_0047(uuid, text, text)
  to exgarasi_app;

revoke all on function public.prevent_vehicle_cart_item()
  from public, anon, authenticated, exgarasi_app;

commit;
