import { NextResponse } from "next/server";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { createAdminRoute } from "@/lib/admin-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = createAdminRoute("sellers.read", getAdminAccess, async () => {
  const sellers = await withAuthenticatedDb((tx) => tx`
    select s.id,s.name,s.slug,s.status::text as status,s.store_type::text as store_type,s.commission_rate_bps,s.created_at,
      u.full_name as owner_name,u.email as owner_email,
      (select sv.status from public.seller_verifications sv where sv.store_id=s.id order by sv.submitted_at desc limit 1) as verification_status,
      (select count(*)::int from public.listings l where l.store_id=s.id) as listing_count
    from public.stores s join public.users u on u.id=s.owner_user_id
    where s.store_type='partner' order by s.created_at desc limit 300
  `);
  return NextResponse.json({ sellers });
});
