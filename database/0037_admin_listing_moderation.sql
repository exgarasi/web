-- Admin-controlled listing moderation.
-- Source-only until migration history reconciliation and explicit release approval.
begin;

create or replace function public.app_admin_review_listing(
  target_listing_id uuid,
  requested_decision text,
  requested_review_note text default null
)
returns table (listing_id uuid, product_id uuid, decision text)
language plpgsql
security definer
set search_path = pg_catalog, public
set row_security = off
as $function$
declare
  listing_row record;
  actor_id uuid := public.app_current_user_id();
begin
  if actor_id is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  -- Match the application RBAC permission catalog.moderate. The generic
  -- app_is_admin() helper intentionally excludes moderators for other RLS
  -- protected resources, so do not broaden that global helper.
  if not exists (
    select 1
    from public.user_roles ur
    where ur.user_id = actor_id
      and ur.role in ('admin', 'super_admin', 'moderator')
  ) then
    raise exception 'FORBIDDEN';
  end if;

  if requested_decision is null
     or requested_decision not in ('approved', 'rejected')
     or coalesce(length(btrim(requested_review_note)), 0) > 1000 then
    raise exception 'INVALID_MODERATION_DECISION';
  end if;
  if requested_decision = 'rejected'
     and coalesce(length(btrim(requested_review_note)), 0) < 3 then
    raise exception 'MODERATION_NOTE_REQUIRED';
  end if;

  select l.id, l.product_id, l.store_id, l.status::text as listing_status,
         p.moderation_status, s.status::text as store_status
    into listing_row
  from public.listings l
  join public.products p on p.id = l.product_id
  join public.stores s on s.id = l.store_id
  where l.id = target_listing_id
  for update of l, p, s;

  if not found then
    raise exception 'LISTING_NOT_FOUND';
  end if;
  if listing_row.listing_status not in ('draft', 'pending_review')
     or listing_row.moderation_status not in ('pending', 'pending_review') then
    raise exception 'LISTING_NOT_PENDING';
  end if;
  if listing_row.store_status <> 'active' then
    raise exception 'STORE_NOT_ACTIVE';
  end if;
  if not exists (
    select 1 from public.listing_images li
    where li.listing_id = target_listing_id
  ) then
    raise exception 'LISTING_IMAGE_REQUIRED';
  end if;

  update public.products
  set moderation_status = requested_decision,
      updated_at = now()
  where id = listing_row.product_id;

  update public.listings
  set status = case when requested_decision = 'approved'
                    then 'active'::public.listing_status
                    else 'rejected'::public.listing_status end,
      updated_at = now()
  where id = target_listing_id;

  insert into public.audit_logs(
    actor_user_id, action, resource_type, resource_id, metadata
  ) values (
    actor_id,
    case when requested_decision = 'approved'
      then 'catalog.listing_approved' else 'catalog.listing_rejected' end,
    'listing',
    target_listing_id,
    jsonb_build_object(
      'product_id', listing_row.product_id,
      'store_id', listing_row.store_id,
      'review_note', nullif(btrim(requested_review_note), '')
    )
  );

  return query select target_listing_id, listing_row.product_id, requested_decision;
end;
$function$;

revoke all on function public.app_admin_review_listing(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.app_admin_review_listing(uuid, text, text)
  to exgarasi_app;

commit;
