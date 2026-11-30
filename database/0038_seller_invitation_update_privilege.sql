-- Permit the application runtime to revoke pending Seller invitations.
-- RLS policy invitations_admin_only remains the row-level authorization gate.
-- Grant only the status column required by the existing revocation route.
begin;

grant update (status) on table public.seller_invitations to exgarasi_app;

commit;
