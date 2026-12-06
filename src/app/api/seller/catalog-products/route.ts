import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { publicErrorMessage } from "@/lib/public-error";
import { readSellerJsonBody } from "@/lib/seller-json";
import { isSellerCatalogWriteGrantUnavailable, parseSellerCatalogProduct } from "@/lib/seller-catalog-product";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await readSellerJsonBody(request, 32 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error === "too_large" ? "Permintaan terlalu besar." : "Data produk tidak valid." }, {
      status: body.error === "too_large" ? 413 : 400,
    });
  }

  const product = parseSellerCatalogProduct(body.value);
  if (!product) return NextResponse.json({ error: "Periksa kembali kategori, SKU, harga, stok, dan detail produk." }, { status: 400 });

  try {
    const rows = await withAuthenticatedDb((tx) => tx`
      select public.seller_bulk_upsert_listing(
        ${product.storeId}::uuid,
        null::uuid,
        ${JSON.stringify(product)}::jsonb,
        ARRAY[]::text[]
      ) as listing_id
    `);
    const listingId = rows[0]?.listing_id;
    if (typeof listingId !== "string") throw new Error("LISTING_CREATE_FAILED");
    return NextResponse.json({ listingId, status: "draft", moderationStatus: "pending" }, { status: 201 });
  } catch (error) {
    if (isSellerCatalogWriteGrantUnavailable(error)) {
      return NextResponse.json({ error: "Pembuatan produk katalog belum diaktifkan pada lingkungan ini." }, { status: 503 });
    }
    const message = error instanceof Error ? error.message : "Gagal menyimpan produk.";
    const status = message === "UNAUTHENTICATED" ? 401
      : ["FORBIDDEN", "SELLER_ROLE_REQUIRED"].includes(message) ? 403
      : ["INVALID_PRODUCT_DATA", "CATEGORY_NOT_FOUND", "CATEGORY_AMBIGUOUS", "VEHICLE_CATEGORY_NOT_SUPPORTED", "BRAND_NOT_FOUND", "DUPLICATE_SKU"].includes(message) ? 400
      : 500;
    return NextResponse.json({ error: publicErrorMessage(error, "Gagal menyimpan produk.", {
      UNAUTHENTICATED: "Silakan masuk terlebih dahulu.",
      FORBIDDEN: "Toko tidak aktif atau akses katalog tidak diizinkan.",
      SELLER_ROLE_REQUIRED: "Akun ini belum memiliki akses seller.",
      INVALID_PRODUCT_DATA: "Data produk tidak valid.",
      CATEGORY_NOT_FOUND: "Kategori tidak aktif atau tidak ditemukan.",
      CATEGORY_AMBIGUOUS: "Nama kategori belum unik. Pilih kategori lain atau laporkan ke Admin.",
      VEHICLE_CATEGORY_NOT_SUPPORTED: "Gunakan formulir khusus kendaraan untuk kategori kendaraan.",
      BRAND_NOT_FOUND: "Merek belum tersedia di katalog EXGARASI.",
      DUPLICATE_SKU: "SKU sudah digunakan oleh produk lain di toko ini.",
    }) }, { status });
  }
}
