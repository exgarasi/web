-- EXGARASI 0050: disable the legacy public seller-application RPC.
-- The Partner Seller program is invite-only. The legacy function has no
-- application route in the current codebase and remains executable by the
-- runtime role unless explicitly revoked.
-- Forward-only source. Do not apply until migration reconciliation, recovery
-- evidence, and explicit Production release approval are complete.
begin;

do $revoke_legacy_seller_application$
begin
  if to_regprocedure('public.app_submit_seller_application(text,text,text,text)') is not null then
    execute 'revoke all on function public.app_submit_seller_application(text,text,text,text) from public, anon, authenticated, exgarasi_app, service_role';
  end if;
end;
$revoke_legacy_seller_application$;

commit;
