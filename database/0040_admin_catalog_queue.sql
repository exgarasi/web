-- EXGARASI 0040: expose only the admin catalog review queue through a narrow definer function.
-- This avoids widening legacy RLS policies for moderators or other resources.
begin;

create or replace function public.app_admin_catalog_queue()
returns table (
  listing_id uuid,
  seller_sku text,
  title text,
  price_amount text,
  currency text,
  condition text,
  listing_status text,
  moderation_status text,
  store_name text,
  stock integer,
  image_key text
)
language plpgsql
security definer
set search_path = pg_catalog, public
set row_security = off
as $function$
declare
  actor_id uuid := public.app_current_user_id();
begin
  if actor_id is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  if not exists (
    select 1
    from public.users u
    join public.user_roles ur on ur.user_id = u.id
    where u.id = actor_id
      and u.status = 'active'
      and ur.role in ('admin', 'super_admin', 'moderator')
  ) then
    raise exception 'FORBIDDEN';
  end if;

  return query
    select l.id, l.seller_sku, coalesce(l.title_override, p.title),
      l.price_amount::text, l.currency::text, l.condition::text,
      l.status::text, p.moderation_status, s.name,
      coalesce(i.available_stock, i.physical_stock - i.reserved_stock, 0)::integer,
      (select li.object_key from public.listing_images li
       where li.listing_id = l.id
       order by li.sort_order, li.created_at limit 1)
    from public.listings l
    join public.products p on p.id = l.product_id
    join public.stores s on s.id = l.store_id
    left join public.inventories i on i.listing_id = l.id
    order by
      case when p.moderation_status in ('pending', 'pending_review') then 0 else 1 end,
      l.created_at desc
    limit 100;
end;
$function$;

revoke all on function public.app_admin_catalog_queue() from public, anon, authenticated;
grant execute on function public.app_admin_catalog_queue() to exgarasi_app;

commit;
