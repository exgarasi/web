-- EXGARASI migration 0032: keep the order-buyer RLS helper private to the application role.
-- RLS policies call this helper internally; it is not a public PostgREST RPC.
REVOKE ALL ON FUNCTION public.app_is_order_buyer(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.app_is_order_buyer(uuid) TO exgarasi_app;
