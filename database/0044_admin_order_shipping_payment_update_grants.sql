-- Admin order shipping confirmation and payment review permissions.
-- RLS policies remain the authorization boundary for row-level access.
-- This migration is idempotent and does not modify existing order/payment data.

GRANT UPDATE ON TABLE public.orders TO exgarasi_app;
GRANT UPDATE ON TABLE public.payments TO exgarasi_app;
