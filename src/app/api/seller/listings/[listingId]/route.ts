import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { publicErrorMessage } from "@/lib/public-error";
import { readSellerJsonBody } from "@/lib/seller-json";
import { parseSellerListingEditInput } from "@/lib/seller-listing-edit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request, context: { params: Promise<{ listingId: string }> }) {
  const { listingId } = await context.params;
  if (!uuid.test(listingId)) return NextResponse.json({ error: "Listing tidak ditemukan." }, { status: 404 });
  const parsedBody = await readSellerJsonBody(request, 16 * 1024);
  if (!parsedBody.ok) return NextResponse.json({ error: parsedBody.error === "too_large" ? "Permintaan terlalu besar." : "Data produk tidak valid." }, { status: parsedBody.error === "too_large" ? 413 : 400 });
  const input = parseSellerListingEditInput(parsedBody.value);
  if (!input) return NextResponse.json({ error: "Periksa kembali SKU, judul, deskripsi, kondisi, harga, dan stok." }, { status: 400 });

  try {
    const updatedId = await withAuthenticatedDb(async (tx) => {
      const owned = await tx`
        select l.attributes
        from public.listings l
        join public.stores s on s.id=l.store_id
        left join public.store_members sm on sm.store_id=s.id and sm.user_id=public.app_current_user_id()
        where l.id=${listingId}::uuid and l.status <> 'archived' and s.status='active'
          and (s.owner_user_id=public.app_current_user_id() or sm.member_role in ('owner','manager','catalog'))
        limit 1
      `;
      if (!owned.length) throw new Error("LISTING_NOT_FOUND");
      const attributes = owned[0].attributes ?? {};
      const rows = await tx`
        select public.update_seller_catalog_listing(
          ${listingId}::uuid,
          ${input.sellerSku},
          ${input.title},
          ${input.description},
          ${input.condition},
          ${BigInt(input.priceAmount)}::bigint,
          ${input.stock}::integer,
          ${JSON.stringify(attributes)}::jsonb
        ) as listing_id
      `;
      return String(rows[0]?.listing_id ?? "");
    });
    if (!updatedId) throw new Error("LISTING_NOT_FOUND");
    return NextResponse.json({ listingId: updatedId, updated: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal menyimpan perubahan produk.";
    const status = message === "UNAUTHENTICATED" ? 401
      : ["FORBIDDEN", "SELLER_ROLE_REQUIRED"].includes(message) ? 403
      : message === "LISTING_NOT_FOUND" ? 404
      : message === "STOCK_BELOW_RESERVED" ? 409
      : ["INVALID_SKU", "INVALID_TITLE", "INVALID_CONDITION", "INVALID_PRICE_OR_STOCK", "INVALID_ATTRIBUTES", "SKU_ALREADY_EXISTS"].includes(message) ? 400
      : 500;
    return NextResponse.json({ error: publicErrorMessage(error, "Gagal menyimpan perubahan produk.", {
      UNAUTHENTICATED: "Silakan masuk kembali.",
      FORBIDDEN: "Anda tidak memiliki akses edit ke produk ini.",
      SELLER_ROLE_REQUIRED: "Akun ini belum memiliki akses seller.",
      LISTING_NOT_FOUND: "Produk tidak ditemukan atau toko tidak aktif.",
      STOCK_BELOW_RESERVED: "Stok fisik tidak boleh lebih rendah dari stok yang sedang dipesan.",
      INVALID_SKU: "SKU harus 1–64 karakter dan hanya berisi huruf, angka, titik, garis bawah, atau tanda hubung.",
      SKU_ALREADY_EXISTS: "SKU sudah dipakai produk lain di toko ini.",
    }) }, { status });
  }
}
