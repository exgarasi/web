-- Seller order fulfillment and shipment tracking.
-- Source-only until migration history reconciliation and explicit release approval.
begin;

create or replace function public.app_seller_update_fulfillment(
  target_sub_order_id uuid,
  requested_status text,
  requested_courier_code text default null,
  requested_service_name text default null,
  requested_tracking_number text default null,
  requested_event_description text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
set row_security = off
as $function$
declare
  v_current_user_id uuid := public.app_current_user_id();
  order_row record;
  shipment_id uuid;
  current_status text;
  next_order_status public.order_status;
begin
  if v_current_user_id is null then raise exception 'UNAUTHENTICATED'; end if;
  if requested_status not in ('processing', 'ready_to_ship', 'shipped')
     or coalesce(length(requested_service_name), 0) > 80
     or coalesce(length(requested_event_description), 0) > 500 then
    raise exception 'INVALID_SHIPMENT_DETAILS';
  end if;

  select so.id, so.order_id, so.store_id, so.status::text as status,
         o.status::text as order_status, s.owner_user_id
    into order_row
  from public.sub_orders so
  join public.orders o on o.id = so.order_id
  join public.stores s on s.id = so.store_id
  where so.id = target_sub_order_id
  for update of so, o;

  if not found then raise exception 'SUB_ORDER_NOT_FOUND'; end if;
  if not public.app_is_admin()
     and order_row.owner_user_id <> v_current_user_id
     and not exists (
       select 1 from public.store_members sm
       where sm.store_id = order_row.store_id
         and sm.user_id = v_current_user_id
         and sm.member_role in ('owner', 'manager', 'fulfillment')
     ) then raise exception 'FORBIDDEN'; end if;

  if order_row.order_status not in ('paid', 'processing', 'partially_shipped') then
    raise exception 'ORDER_NOT_FULFILLABLE';
  end if;
  if not exists (
    select 1 from public.payments p
    where p.order_id = order_row.order_id and p.status = 'paid'
  ) then raise exception 'ORDER_NOT_PAID'; end if;

  current_status := order_row.status;
  if not (
    (current_status = 'awaiting_fulfillment' and requested_status = 'processing')
    or (current_status = 'processing' and requested_status = 'ready_to_ship')
    or (current_status = 'ready_to_ship' and requested_status = 'shipped')
  ) then raise exception 'INVALID_FULFILLMENT_TRANSITION'; end if;

  if requested_status = 'shipped' then
    if requested_courier_code is null
       or requested_courier_code !~ '^[a-z0-9][a-z0-9_-]{1,31}$'
       or requested_tracking_number is null
       or requested_tracking_number !~ '^[A-Za-z0-9][A-Za-z0-9-]{3,63}$'
       or length(coalesce(requested_event_description, '')) < 3 then
      raise exception 'INVALID_SHIPMENT_DETAILS';
    end if;

    select sh.id into shipment_id
    from public.shipments sh
    where sh.sub_order_id = target_sub_order_id
    order by sh.created_at desc limit 1
    for update;

    if shipment_id is null then
      insert into public.shipments(
        sub_order_id, courier_code, service_name, tracking_number,
        status, shipped_at
      ) values (
        target_sub_order_id, requested_courier_code, requested_service_name,
        requested_tracking_number, 'shipped', now()
      ) returning id into shipment_id;
    else
      update public.shipments
      set courier_code = requested_courier_code,
          service_name = requested_service_name,
          tracking_number = requested_tracking_number,
          status = 'shipped',
          shipped_at = coalesce(shipped_at, now())
      where id = shipment_id;
    end if;

    insert into public.tracking_events(shipment_id, event_code, description, event_time)
    values (shipment_id, 'seller_shipped', requested_event_description, now());
  end if;

  update public.sub_orders
  set status = requested_status::public.sub_order_status, updated_at = now()
  where id = target_sub_order_id;

  select case
    when bool_and(so.status = 'completed') then 'completed'::public.order_status
    when bool_and(so.status in ('shipped', 'completed')) then 'shipped'::public.order_status
    when bool_or(so.status in ('shipped', 'completed')) then 'partially_shipped'::public.order_status
    else 'processing'::public.order_status
  end
  into next_order_status
  from public.sub_orders so where so.order_id = order_row.order_id;

  update public.orders
  set status = next_order_status, updated_at = now()
  where id = order_row.order_id
    and status in ('paid', 'processing', 'partially_shipped');

  insert into public.audit_logs(actor_user_id, action, resource_type, resource_id, metadata)
  values (
    v_current_user_id, 'seller.fulfillment_updated', 'sub_order', target_sub_order_id,
    jsonb_build_object('from_status', current_status, 'to_status', requested_status,
      'shipment_id', shipment_id,
      'courier_code', case when requested_status = 'shipped' then requested_courier_code else null end)
  );

  return jsonb_build_object('sub_order_id', target_sub_order_id,
    'status', requested_status, 'shipment_id', shipment_id);
end;
$function$;

create or replace function public.app_seller_add_tracking_event(
  target_sub_order_id uuid,
  requested_event_description text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
set row_security = off
as $function$
declare
  v_current_user_id uuid := public.app_current_user_id();
  order_row record;
  shipment_id uuid;
  event_id uuid;
begin
  if v_current_user_id is null then raise exception 'UNAUTHENTICATED'; end if;
  if requested_event_description is null
     or length(btrim(requested_event_description)) < 3
     or length(requested_event_description) > 500 then
    raise exception 'INVALID_TRACKING_DESCRIPTION';
  end if;

  select so.order_id, so.store_id, so.status::text as sub_order_status,
         o.status::text as order_status, s.owner_user_id
    into order_row
  from public.sub_orders so
  join public.orders o on o.id = so.order_id
  join public.stores s on s.id = so.store_id
  where so.id = target_sub_order_id
  for update of so, o;

  if not found then raise exception 'SUB_ORDER_NOT_FOUND'; end if;
  if not public.app_is_admin()
     and order_row.owner_user_id <> v_current_user_id
     and not exists (
       select 1 from public.store_members sm
       where sm.store_id = order_row.store_id
         and sm.user_id = v_current_user_id
         and sm.member_role in ('owner', 'manager', 'fulfillment')
     ) then raise exception 'FORBIDDEN'; end if;
  if order_row.sub_order_status <> 'shipped'
     or order_row.order_status not in ('shipped', 'partially_shipped') then
    raise exception 'ORDER_NOT_SHIPPED';
  end if;
  if not exists (
    select 1 from public.payments p
    where p.order_id = order_row.order_id and p.status = 'paid'
  ) then raise exception 'ORDER_NOT_PAID'; end if;

  select sh.id into shipment_id
  from public.shipments sh
  where sh.sub_order_id = target_sub_order_id and sh.status = 'shipped'
  order by sh.created_at desc limit 1
  for update;
  if shipment_id is null then raise exception 'SHIPMENT_NOT_FOUND'; end if;

  insert into public.tracking_events(shipment_id, event_code, description, event_time)
  values (shipment_id, 'seller_update', btrim(requested_event_description), now())
  returning id into event_id;

  insert into public.audit_logs(actor_user_id, action, resource_type, resource_id, metadata)
  values (
    v_current_user_id, 'seller.tracking_event_added', 'shipment', shipment_id,
    jsonb_build_object('sub_order_id', target_sub_order_id, 'event_id', event_id)
  );
  return event_id;
end;
$function$;

revoke all on function public.app_seller_update_fulfillment(uuid, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.app_seller_update_fulfillment(uuid, text, text, text, text, text)
  to exgarasi_app;
revoke all on function public.app_seller_add_tracking_event(uuid, text)
  from public, anon, authenticated;
grant execute on function public.app_seller_add_tracking_event(uuid, text)
  to exgarasi_app;

commit;
