-- Break the circular RLS dependency between orders and sub_orders.
-- orders SELECT policy checks sub_orders; sub_orders SELECT policy must not
-- query orders directly because that creates infinite RLS recursion.

CREATE OR REPLACE FUNCTION public.app_is_order_buyer(target_order uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
SET row_security = off
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.orders AS o
    WHERE o.id = target_order
      AND o.buyer_user_id = public.app_current_user_id()
  );
$$;

REVOKE ALL ON FUNCTION public.app_is_order_buyer(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.app_is_order_buyer(uuid) TO exgarasi_app;

DROP POLICY IF EXISTS sub_orders_store_buyer_admin ON public.sub_orders;

CREATE POLICY sub_orders_store_buyer_admin
ON public.sub_orders
FOR SELECT
USING (
  public.app_is_admin()
  OR public.app_is_store_member(store_id)
  OR public.app_is_order_buyer(order_id)
);
