import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { publicErrorMessage } from "@/lib/public-error";
import { parseSellerListingId } from "@/lib/seller-listing-deactivation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_request: Request, context: { params: Promise<{ listingId: string }> }) {
  const { listingId: rawListingId } = await context.params;
  const listingId = parseSellerListingId(rawListingId);
  if (!listingId) return NextResponse.json({ error: "ID listing tidak valid." }, { status: 400 });

  try {
    const result = await withAuthenticatedDb(async (tx) => {
      const archived = await tx`
        update public.listings l
        set status='archived', updated_at=now()
        from public.stores s
        where l.id=${listingId}::uuid
          and s.id=l.store_id
          and (
            s.owner_user_id=public.app_current_user_id()
            or exists(
              select 1 from public.store_members sm
              where sm.store_id=s.id and sm.user_id=public.app_current_user_id()
                and sm.member_role in ('owner','manager','catalog')
            )
          )
          and l.status <> 'archived'
        returning l.id
      `;
      if (archived.length) return { id: archived[0].id, alreadyArchived: false };

      const current = await tx`
        select l.id, l.status::text as status
        from public.listings l
        join public.stores s on s.id=l.store_id
        where l.id=${listingId}::uuid
          and (
            s.owner_user_id=public.app_current_user_id()
            or exists(
              select 1 from public.store_members sm
              where sm.store_id=s.id and sm.user_id=public.app_current_user_id()
                and sm.member_role in ('owner','manager','catalog')
            )
          )
        limit 1
      `;
      if (!current.length) throw new Error("LISTING_NOT_FOUND");
      if (String(current[0].status) === "archived") return { id: current[0].id, alreadyArchived: true };
      throw new Error("LISTING_DEACTIVATION_CONFLICT");
    });
    return NextResponse.json({ listingId: result.id, status: "archived", alreadyArchived: result.alreadyArchived });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal mengarsipkan listing.";
    const status = message === "UNAUTHENTICATED" ? 401
      : message === "LISTING_NOT_FOUND" ? 404
      : message === "LISTING_DEACTIVATION_CONFLICT" ? 409
      : 500;
    return NextResponse.json({ error: publicErrorMessage(error, "Gagal mengarsipkan listing.", {
      UNAUTHENTICATED: "Silakan masuk terlebih dahulu.",
      LISTING_NOT_FOUND: "Listing tidak ditemukan atau bukan milik toko yang Anda kelola.",
      LISTING_DEACTIVATION_CONFLICT: "Status listing berubah. Muat ulang halaman sebelum mencoba lagi.",
    }) }, { status });
  }
}

