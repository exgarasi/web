import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { isSellerCatalogWriteGrantUnavailable } from "@/lib/seller-catalog-product";
import { readMultipartFormDataWithinLimit } from "@/lib/request-form-data";
import {
  parseSellerBulkCsv,
  SELLER_BULK_CSV_MAX_BYTES,
  type SellerBulkCsvIssue,
} from "@/lib/seller-bulk-csv-import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

class BulkImportRowError extends Error {
  constructor(readonly rowNumber: number, readonly cause: unknown) {
    super("BULK_IMPORT_ROW_FAILED");
  }
}

function failure(error: unknown): { status: number; message: string } {
  const message = error instanceof Error ? error.message : "";
  if (message === "UNAUTHENTICATED") return { status: 401, message: "Silakan masuk kembali." };
  if (["FORBIDDEN", "SELLER_ROLE_REQUIRED"].includes(message)) return { status: 403, message: "Toko tidak aktif atau akses katalog tidak diizinkan." };
  if (message === "STORE_NOT_ACTIVE") return { status: 409, message: "Toko belum aktif." };
  if (message === "DUPLICATE_SKU") return { status: 409, message: "SKU sudah digunakan di toko ini." };
  if (["CATEGORY_NOT_FOUND", "CATEGORY_NOT_BUYER_VISIBLE", "CATEGORY_AMBIGUOUS", "BRAND_NOT_FOUND", "INVALID_PRODUCT_DATA", "VEHICLE_CATEGORY_NOT_SUPPORTED", "LISTING_NOT_FOUND", "VEHICLE_LISTING_NOT_SUPPORTED", "INVALID_IMAGE_KEY"].includes(message)) {
    return { status: 422, message: "Kategori, merek, listing, foto, atau data produk pada baris ini tidak dapat diproses." };
  }
  return { status: 500, message: "Impor CSV gagal. Tidak ada perubahan yang disimpan." };
}

export async function POST(request: Request) {
  try {
    const form = await readMultipartFormDataWithinLimit(request, SELLER_BULK_CSV_MAX_BYTES + 128 * 1024);
    const file = form.get("file");
    const storeId = String(form.get("storeId") ?? "");
    if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".csv")) {
      return NextResponse.json({ error: "Pilih file CSV." }, { status: 400 });
    }
    if (file.size < 1 || file.size > SELLER_BULK_CSV_MAX_BYTES) {
      return NextResponse.json({ error: "Ukuran CSV maksimal 2 MB." }, { status: 413 });
    }

    const parsed = parseSellerBulkCsv(
      await file.text(),
      storeId,
      process.env.R2_PUBLIC_BASE_URL ?? "https://media.exgarasi.id",
    );
    if (!parsed.ok) {
      const issues: SellerBulkCsvIssue[] = parsed.issues;
      return NextResponse.json({ error: "Perbaiki data CSV sebelum impor.", issues }, { status: 422 });
    }

    const result = await withAuthenticatedDb(async (tx) => {
      let created = 0;
      const categoryIds = [...new Set(parsed.products.map((row) => row.categoryId.toLowerCase()))];
      const categoryRows = await tx`
        select c.id, c.name,
          (select count(*)::int from public.categories matching
           left join public.categories matching_root on matching_root.id=matching.parent_id
           where matching.is_active and lower(matching.name)=lower(c.name) and (
             (matching.parent_id is null and matching.slug like 'catalog-%')
             or (matching.parent_id is not null and matching_root.parent_id is null and matching_root.is_active=true and matching_root.slug like 'catalog-%')
           )) as rpc_matches
        from public.categories c
        left join public.categories root on root.id=c.parent_id
        where c.id::text=any(${categoryIds}::text[]) and c.is_active and c.vertical='automotive' and (
          (c.parent_id is null and c.slug like 'catalog-%')
          or (c.parent_id is not null and root.parent_id is null and root.is_active=true and root.vertical='automotive' and root.slug like 'catalog-%')
        )
        for share of c
      `;
      const categoryById = new Map(categoryRows.map((row) => [String(row.id).toLowerCase(), {
        name: String(row.name), rpcMatches: Number(row.rpc_matches),
      }]));
      for (const row of parsed.products) {
        const match = categoryById.get(row.categoryId.toLowerCase());
        if (!match) throw new BulkImportRowError(row.rowNumber, new Error("CATEGORY_NOT_BUYER_VISIBLE"));
        if (match.rpcMatches !== 1) throw new BulkImportRowError(row.rowNumber, new Error("CATEGORY_AMBIGUOUS"));
      }
      for (const row of parsed.products) {
        try {
          const rows = await tx`
            select public.seller_bulk_upsert_listing(
              ${storeId}::uuid,
              null::uuid,
              ${JSON.stringify({ ...row.product, category: categoryById.get(row.categoryId.toLowerCase())!.name })}::jsonb,
              ${row.imageKeys}::text[]
            ) as listing_id
          `;
          if (typeof rows[0]?.listing_id !== "string") throw new Error("LISTING_CREATE_FAILED");
          created += 1;
        } catch (error) {
          throw new BulkImportRowError(row.rowNumber, error);
        }
      }
      return { total: parsed.products.length, created };
    });

    return NextResponse.json({ ...result, message: "Impor selesai. Semua produk baru masuk Draft dan menunggu moderasi Admin." });
  } catch (error) {
    if (error instanceof BulkImportRowError) {
      if (isSellerCatalogWriteGrantUnavailable(error.cause)) {
        return NextResponse.json({ error: "Penyimpanan katalog massal belum diizinkan pada lingkungan ini.", rowNumber: error.rowNumber }, { status: 503 });
      }
      const mapped = failure(error.cause);
      return NextResponse.json({ error: mapped.message, rowNumber: error.rowNumber }, { status: mapped.status });
    }
    const message = error instanceof Error ? error.message : "";
    if (message === "REQUEST_BODY_TOO_LARGE") return NextResponse.json({ error: "CSV maksimal 2 MB." }, { status: 413 });
    if (message === "INVALID_MULTIPART_REQUEST") return NextResponse.json({ error: "Formulir CSV tidak valid." }, { status: 400 });
    if (message === "UNAUTHENTICATED") return NextResponse.json({ error: "Silakan masuk kembali." }, { status: 401 });
    return NextResponse.json({ error: "Impor CSV gagal. Tidak ada perubahan yang disimpan." }, { status: 500 });
  }
}
