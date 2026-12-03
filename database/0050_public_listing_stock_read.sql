-- EXGARASI 0050: expose safe public available-stock reads without weakening inventory RLS.
begin;

create or replace function public.app_public_listing_available_stock(target_listing_id uuid)
returns integer
language sql
stable
security definer
set search_path = pg_catalog, public
set row_security = off
as $function$
  select coalesce((
    select i.available_stock::integer
    from public.listings l
    join public.products p on p.id = l.product_id
    join public.stores s on s.id = l.store_id
    join public.inventories i on i.listing_id = l.id
    where l.id = target_listing_id
      and l.status = 'active'
      and s.status = 'active'
      and p.moderation_status = 'approved'
  ), 0);
$function$;

revoke all on function public.app_public_listing_available_stock(uuid)
  from public, anon, authenticated;
grant execute on function public.app_public_listing_available_stock(uuid)
  to exgarasi_app;

commit;
