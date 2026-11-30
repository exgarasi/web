-- Disable legacy Seller write RPCs that conflict with the invite-only seller model
-- and have no supported, reviewed application route in the canonical release.
-- Source-only until migration reconciliation and explicit release approval.
begin;

do $block$
begin
  if to_regprocedure('public.app_submit_seller_application(text,text,text,text)') is not null then
    execute 'revoke all on function public.app_submit_seller_application(text,text,text,text) from public, anon, authenticated, exgarasi_app';
  end if;

  if to_regprocedure('public.seller_bulk_upsert_listing(uuid,uuid,jsonb,text[])') is not null then
    execute 'revoke all on function public.seller_bulk_upsert_listing(uuid,uuid,jsonb,text[]) from public, anon, authenticated, exgarasi_app';
  end if;
end;
$block$;

commit;
