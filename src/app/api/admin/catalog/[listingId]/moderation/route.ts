import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { getAdminAccess } from "@/lib/admin-permissions";
import { publicErrorMessage } from "@/lib/public-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request, context: { params: Promise<{ listingId: string }> }) {
  const access = await getAdminAccess("catalog.moderate");
  if (!access) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const { listingId } = await context.params;
  if (!UUID.test(listingId)) return NextResponse.json({ error: "ID listing tidak valid." }, { status: 400 });
  const body = await request.json().catch(() => null) as { decision?: unknown; note?: unknown } | null;
  const decision = body?.decision === "approved" || body?.decision === "rejected" ? body.decision : "";
  const note = typeof body?.note === "string" ? body.note.trim() : "";
  if (!decision || note.length > 1000 || (decision === "rejected" && note.length < 3)) {
    return NextResponse.json({ error: "Keputusan atau catatan moderasi tidak valid." }, { status: 400 });
  }

  try {
    const result = await withAuthenticatedDb(async (tx) => {
      const rows = decision === "approved"
        ? await tx`
            select listing_id, product_id, decision
            from public.app_admin_approve_complete_listing(${listingId}::uuid)
          `
        : await tx`
            select listing_id, product_id, decision
            from public.app_admin_review_listing(
              ${listingId}::uuid, ${decision}::text, nullif(${note}, '')::text
            )
          `;
      if (!rows.length) throw new Error("LISTING_NOT_PENDING");
      return rows[0];
    });
    return NextResponse.json({ moderation: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const sqlState = typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "";
    if (decision === "approved" && (sqlState === "42883" || (sqlState === "42501" && message !== "FORBIDDEN"))) {
      return NextResponse.json({
        code: "LISTING_APPROVAL_CHECKS_NOT_CONFIGURED",
        error: "Persetujuan listing belum dikonfigurasi aman pada database. Hubungi pemilik sistem.",
      }, { status: 503 });
    }
    const status = message === "UNAUTHENTICATED" ? 401
      : message === "FORBIDDEN" ? 403
      : message === "LISTING_NOT_FOUND" ? 404
      : ["LISTING_NOT_PENDING", "STORE_NOT_ACTIVE"].includes(message) ? 409
      : message === "LISTING_APPROVAL_INCOMPLETE" ? 422
      : ["INVALID_MODERATION_DECISION", "MODERATION_NOTE_REQUIRED", "LISTING_IMAGE_REQUIRED"].includes(message) ? 400
      : 500;
    return NextResponse.json({
      error: publicErrorMessage(error, "Gagal memproses moderasi listing.", {
        UNAUTHENTICATED: "Silakan masuk kembali.",
        FORBIDDEN: "Akun ini tidak memiliki izin moderasi katalog.",
        LISTING_NOT_FOUND: "Listing tidak ditemukan.",
        LISTING_NOT_PENDING: "Listing ini sudah ditinjau atau tidak lagi menunggu moderasi.",
        STORE_NOT_ACTIVE: "Toko tidak aktif dan listing tidak dapat diterbitkan.",
        INVALID_MODERATION_DECISION: "Keputusan moderasi tidak valid.",
        MODERATION_NOTE_REQUIRED: "Alasan penolakan minimal 3 karakter.",
        LISTING_IMAGE_REQUIRED: "Listing harus memiliki minimal satu foto sebelum disetujui.",
        LISTING_APPROVAL_INCOMPLETE: "Lengkapi judul, kategori otomotif aktif, SKU, kondisi, harga, stok, dan foto sebelum persetujuan.",
      }),
    }, { status });
  }
}
