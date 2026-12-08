import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { isSellerCatalogWriteGrantUnavailable } from "@/lib/seller-catalog-product";
import { deleteListingImage, uploadListingImage } from "@/lib/listing-image-storage";
import { readMultipartFormDataWithinLimit } from "@/lib/request-form-data";
import { inspectImageHeader } from "@/lib/image-header";
import {
  parseSellerBulkCsv,
  downloadSellerGoogleDriveImage,
  isAllowedSellerBulkCsvStoreAccess,
  resolveSellerBulkCsvImageRefs,
  SELLER_BULK_CSV_MAX_BYTES,
  SELLER_BULK_CSV_IMPORT_BATCH_MAX_DRIVE_IMAGES,
  SELLER_BULK_CSV_IMPORT_BATCH_MAX_IMAGE_FILES,
  SELLER_BULK_CSV_MAX_IMAGE_BYTES,
  SELLER_BULK_CSV_DRIVE_BATCH_TIMEOUT_MS,
  validateSellerBulkCsvImageFiles,
  type SellerBulkCsvIssue,
} from "@/lib/seller-bulk-csv-import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
  if (["CATEGORY_NOT_FOUND", "CATEGORY_NOT_BUYER_VISIBLE", "CATEGORY_AMBIGUOUS", "BRAND_NOT_FOUND", "INVALID_PRODUCT_DATA", "VEHICLE_CATEGORY_NOT_SUPPORTED", "LISTING_NOT_FOUND", "VEHICLE_LISTING_NOT_SUPPORTED", "INVALID_IMAGE_KEY", "GOOGLE_DRIVE_IMAGE_UNAVAILABLE", "GOOGLE_DRIVE_IMAGE_TOO_LARGE", "GOOGLE_DRIVE_BATCH_TIMEOUT", "TOTAL_IMAGE_BYTES_EXCEEDED", "INVALID_IMAGE_CONTENT"].includes(message)) {
    if (message === "GOOGLE_DRIVE_IMAGE_UNAVAILABLE") return { status: 422, message: "Foto Google Drive tidak dapat diunduh. Atur akses file menjadi siapa saja dengan link, atau pilih foto lokal." };
    if (message === "GOOGLE_DRIVE_IMAGE_TOO_LARGE") return { status: 422, message: "Ukuran foto Google Drive melebihi 8 MB." };
    if (message === "GOOGLE_DRIVE_BATCH_TIMEOUT") return { status: 422, message: "Pengunduhan foto Google Drive melewati batas waktu. Kurangi jumlah tautan atau unggah foto lokal." };
    if (message === "TOTAL_IMAGE_BYTES_EXCEEDED") return { status: 422, message: "Total ukuran seluruh foto maksimal 20 MB per impor." };
    if (message === "INVALID_IMAGE_CONTENT") return { status: 422, message: "Isi tautan bukan gambar JPG, PNG, atau WebP yang valid." };
    return { status: 422, message: "Kategori, merek, listing, foto, atau data produk pada baris ini tidak dapat diproses." };
  }
  return { status: 500, message: "Impor CSV gagal. Tidak ada perubahan yang disimpan." };
}

export async function POST(request: Request) {
  const uploadedKeys: string[] = [];
  let databaseWriteAttempted = false;
  try {
    const form = await readMultipartFormDataWithinLimit(request, SELLER_BULK_CSV_MAX_BYTES + SELLER_BULK_CSV_MAX_IMAGE_BYTES + 512 * 1024);
    const file = form.get("file");
    const storeId = String(form.get("storeId") ?? "");
    if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".csv")) {
      return NextResponse.json({ error: "Pilih file CSV." }, { status: 400 });
    }
    if (file.size < 1 || file.size > SELLER_BULK_CSV_MAX_BYTES) {
      return NextResponse.json({ error: "Ukuran CSV maksimal 2 MB." }, { status: 413 });
    }
    if (!UUID.test(storeId)) return NextResponse.json({ error: "Toko tidak valid." }, { status: 400 });

    const storeAccess = await withAuthenticatedDb(async (tx, appUserId) => tx`
      select s.id,s.status,sm.member_role,(s.owner_user_id=${appUserId}::uuid) as is_owner
      from public.stores s
      left join public.store_members sm on sm.store_id=s.id and sm.user_id=${appUserId}::uuid
      where s.id=${storeId}::uuid and (s.owner_user_id=${appUserId}::uuid or sm.user_id is not null)
      limit 1
    `);
    if (!storeAccess[0]) throw new Error("FORBIDDEN");
    if (storeAccess[0].status !== "active") throw new Error("STORE_NOT_ACTIVE");
    if (!isAllowedSellerBulkCsvStoreAccess({ status: storeAccess[0].status, isOwner: storeAccess[0].is_owner, memberRole: storeAccess[0].member_role })) throw new Error("FORBIDDEN");

    const imageFiles = form.getAll("images").filter((item): item is File => item instanceof File);
    const imageValidation = await validateSellerBulkCsvImageFiles(imageFiles);
    if (imageValidation.issues.length) {
      return NextResponse.json({ error: "Periksa file foto yang dipilih.", issues: imageValidation.issues }, { status: 422 });
    }

    const parsed = parseSellerBulkCsv(
      await file.text(),
      storeId,
      process.env.R2_PUBLIC_BASE_URL ?? "https://media.exgarasi.id",
      new Set(imageValidation.filesByName.keys()),
    );
    let sourceRowNumbers: number[] | null = null;
    const sourceRowNumbersValue = form.get("sourceRowNumbers");
    if (typeof sourceRowNumbersValue === "string" && sourceRowNumbersValue) {
      try {
        const value: unknown = JSON.parse(sourceRowNumbersValue);
        if (!Array.isArray(value) || value.length > 100
          || value.some((rowNumber) => !Number.isInteger(rowNumber) || rowNumber < 2 || rowNumber > 101)
          || new Set(value).size !== value.length) {
          return NextResponse.json({ error: "Pemetaan nomor baris impor tidak valid." }, { status: 400 });
        }
        sourceRowNumbers = value as number[];
      } catch {
        return NextResponse.json({ error: "Pemetaan nomor baris impor tidak valid." }, { status: 400 });
      }
    }
    const mapSourceRow = (rowNumber: number) => sourceRowNumbers?.[rowNumber - 2] ?? rowNumber;
    const rowIssues: SellerBulkCsvIssue[] = (parsed.ok ? [] : [...parsed.issues]).map((issue) => issue.rowNumber
      ? { ...issue, rowNumber: mapSourceRow(issue.rowNumber) }
      : issue);
    const parsedProducts = (parsed.products ?? []).map((row) => ({ ...row, rowNumber: mapSourceRow(row.rowNumber) }));
    if (parsedProducts.length === 0) {
      return NextResponse.json({ error: "Tidak ada baris produk valid untuk diimpor.", issues: rowIssues }, { status: 422 });
    }
    const allRows = new Set([...parsedProducts.map((row) => row.rowNumber), ...rowIssues.flatMap((issue) => issue.rowNumber ? [issue.rowNumber] : [])]);
    let eligibleProducts = parsedProducts.filter((row) => !rowIssues.some((issue) => issue.rowNumber === row.rowNumber));
    const preflight = await withAuthenticatedDb(async (tx) => {
      const categoryIds = [...new Set(eligibleProducts.map((row) => row.categoryId.toLowerCase()))];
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
        where c.id=any(${categoryIds}::uuid[]) and c.is_active and c.vertical='automotive' and (
          (c.parent_id is null and c.slug like 'catalog-%')
          or (c.parent_id is not null and root.parent_id is null and root.is_active=true and root.vertical='automotive' and root.slug like 'catalog-%')
        )
        for share of c
      `;
      const categories = new Map(categoryRows.map((row) => [String(row.id).toLowerCase(), Number(row.rpc_matches)]));
      const brands = await tx`select name from public.brands`;
      const brandNames = new Set(brands.map((row) => String(row.name).trim().toLowerCase()));
      const existingRows = await tx`select seller_sku from public.listings where store_id=${storeId}::uuid`;
      const existingSkus = new Set(existingRows.map((row) => String(row.seller_sku).toLowerCase()));
      const allowed: typeof eligibleProducts = [];
      for (const row of eligibleProducts) {
        const categoryMatches = categories.get(row.categoryId.toLowerCase());
        if (categoryMatches === undefined) rowIssues.push({ rowNumber: row.rowNumber, field: "category_id", message: "ID kategori tidak ditemukan atau tidak termasuk kategori Buyer automotive yang aktif." });
        else if (categoryMatches !== 1) rowIssues.push({ rowNumber: row.rowNumber, field: "category_id", message: "Kategori memiliki nama ambigu pada RPC katalog. Hubungi Admin." });
        if (row.product.brand && !brandNames.has(row.product.brand.trim().toLowerCase())) rowIssues.push({ rowNumber: row.rowNumber, field: "brand", message: "Merek belum terdaftar di katalog EXGARASI." });
        if (existingSkus.has(row.product.sku.toLowerCase())) rowIssues.push({ rowNumber: row.rowNumber, field: "sku", message: "SKU sudah digunakan di toko ini." });
        if (!rowIssues.some((issue) => issue.rowNumber === row.rowNumber)) allowed.push(row);
      }
      return allowed;
    });
    eligibleProducts = preflight;

    const batchDriveIds = new Set(eligibleProducts.flatMap((row) => row.imageRefs
      .filter((reference) => reference.kind === "google-drive")
      .map((reference) => reference.kind === "google-drive" ? reference.value : "")));
    const batchPhotoCount = eligibleProducts.reduce((count, row) => count
      + row.imageRefs.filter((reference) => reference.kind === "google-drive" || reference.kind === "upload").length, 0);
    if (batchDriveIds.size > SELLER_BULK_CSV_IMPORT_BATCH_MAX_DRIVE_IMAGES
      || batchPhotoCount > SELLER_BULK_CSV_IMPORT_BATCH_MAX_IMAGE_FILES) {
      return NextResponse.json({
        error: "Batch impor melebihi batas aman. Gunakan tombol impor Seller agar CSV otomatis dibagi menjadi beberapa batch.",
      }, { status: 422 });
    }

    const imageKeysByName = new Map<string, string>();
    const imageKeysByDriveId = new Map<string, string>();
    const fileNamesToUpload = new Set(eligibleProducts.flatMap((row) => row.imageRefs
      .filter((reference) => reference.kind === "upload")
      .map((reference) => reference.value.toLowerCase())));
    for (const name of fileNamesToUpload) {
      const imageFile = imageValidation.filesByName.get(name);
      if (!imageFile) throw new Error("CSV_IMAGE_FILE_MISSING");
      const bytes = new Uint8Array(await imageFile.arrayBuffer());
      const detected = inspectImageHeader(bytes);
      if (!detected) throw new Error("INVALID_IMAGE_CONTENT");
      const key = `seller-media/${storeId}/${crypto.randomUUID()}.${detected.extension}`;
      uploadedKeys.push(key);
      await uploadListingImage(key, bytes, detected.mime);
      imageKeysByName.set(name, key);
    }

    const driveImagesToUpload = new Map<string, number>();
    for (const row of eligibleProducts) {
      for (const reference of row.imageRefs) {
        if (reference.kind === "google-drive" && !driveImagesToUpload.has(reference.value)) driveImagesToUpload.set(reference.value, row.rowNumber);
      }
    }
    let totalImageBytes = [...fileNamesToUpload].reduce((total, name) => total + (imageValidation.filesByName.get(name)?.size ?? 0), 0);
    const driveBytesById = new Map<string, number>();
    const driveBatchSignal = AbortSignal.timeout(SELLER_BULK_CSV_DRIVE_BATCH_TIMEOUT_MS);
    for (const [fileId, rowNumber] of driveImagesToUpload) {
      if (!eligibleProducts.some((row) => row.rowNumber === rowNumber)) continue;
      let pendingKey: string | null = null;
      try {
        const image = await downloadSellerGoogleDriveImage(fileId, fetch, driveBatchSignal);
        if (totalImageBytes + image.bytes.byteLength > SELLER_BULK_CSV_MAX_IMAGE_BYTES) throw new Error("TOTAL_IMAGE_BYTES_EXCEEDED");
        const key = `seller-media/${storeId}/${crypto.randomUUID()}.${image.extension}`;
        pendingKey = key;
        uploadedKeys.push(key);
        await uploadListingImage(key, image.bytes, image.mime);
        imageKeysByDriveId.set(fileId, key);
        pendingKey = null;
        totalImageBytes += image.bytes.byteLength;
        driveBytesById.set(fileId, image.bytes.byteLength);
      } catch (error) {
        const failedProduct = eligibleProducts.find((row) => row.rowNumber === rowNumber);
        const failedKeys = [...(failedProduct?.imageRefs.flatMap((reference) => {
          const key = reference.kind === "upload" ? imageKeysByName.get(reference.value.toLowerCase())
            : reference.kind === "google-drive" ? imageKeysByDriveId.get(reference.value) : undefined;
          return key ? [key] : [];
        }) ?? []), ...(pendingKey ? [pendingKey] : [])];
        const cleanup = await Promise.allSettled(failedKeys.map((key) => deleteListingImage(key)));
        if (cleanup.some((entry) => entry.status === "rejected")) throw new Error("CSV_IMAGE_CLEANUP_FAILED");
        for (const key of failedKeys) uploadedKeys.splice(uploadedKeys.indexOf(key), 1);
        if (failedProduct) {
          for (const reference of failedProduct.imageRefs) {
            if (reference.kind === "upload") {
              const name = reference.value.toLowerCase();
              imageKeysByName.delete(name);
              totalImageBytes -= imageValidation.filesByName.get(name)?.size ?? 0;
            } else if (reference.kind === "google-drive") {
              imageKeysByDriveId.delete(reference.value);
              totalImageBytes -= driveBytesById.get(reference.value) ?? 0;
              driveBytesById.delete(reference.value);
            }
          }
        }
        eligibleProducts = eligibleProducts.filter((row) => row.rowNumber !== rowNumber);
        rowIssues.push({ rowNumber, field: "images", message: failure(error).message });
      }
    }

    const skippedRows = new Set(rowIssues.flatMap((issue) => issue.rowNumber ? [issue.rowNumber] : []));
    if (eligibleProducts.length === 0) {
      return NextResponse.json({ total: allRows.size, created: 0, skipped: skippedRows.size, issues: rowIssues, listings: [], message: "Tidak ada produk valid untuk disimpan. Perbaiki baris yang ditandai lalu validasi ulang." });
    }

    databaseWriteAttempted = true;
    const result = await withAuthenticatedDb(async (tx) => {
      let created = 0;
      const listings: Array<{ rowNumber: number; listingId: string }> = [];
      const categoryIds = [...new Set(eligibleProducts.map((row) => row.categoryId.toLowerCase()))];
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
        where c.id=any(${categoryIds}::uuid[]) and c.is_active and c.vertical='automotive' and (
          (c.parent_id is null and c.slug like 'catalog-%')
          or (c.parent_id is not null and root.parent_id is null and root.is_active=true and root.vertical='automotive' and root.slug like 'catalog-%')
        )
        for share of c
      `;
      const categoryById = new Map(categoryRows.map((row) => [String(row.id).toLowerCase(), {
        name: String(row.name), rpcMatches: Number(row.rpc_matches),
      }]));
      for (const row of eligibleProducts) {
        const match = categoryById.get(row.categoryId.toLowerCase());
        if (!match) throw new BulkImportRowError(row.rowNumber, new Error("CATEGORY_NOT_BUYER_VISIBLE"));
        if (match.rpcMatches !== 1) throw new BulkImportRowError(row.rowNumber, new Error("CATEGORY_AMBIGUOUS"));
      }
      for (const row of eligibleProducts) {
        try {
          const rows = await tx`
            select public.seller_bulk_upsert_listing(
              ${storeId}::uuid,
              null::uuid,
              ${JSON.stringify({ ...row.product, category: categoryById.get(row.categoryId.toLowerCase())!.name })}::jsonb,
              ${resolveSellerBulkCsvImageRefs(row.imageRefs, imageKeysByName, imageKeysByDriveId)}::text[]
            ) as listing_id
          `;
          if (typeof rows[0]?.listing_id !== "string") throw new Error("LISTING_CREATE_FAILED");
          created += 1;
          listings.push({ rowNumber: row.rowNumber, listingId: rows[0].listing_id });
        } catch (error) {
          throw new BulkImportRowError(row.rowNumber, error);
        }
      }
      return { total: allRows.size, created, skipped: skippedRows.size, issues: rowIssues, listings };
    });

    return NextResponse.json({ ...result, message: result.skipped > 0
      ? `${result.created} produk valid masuk Draft. ${result.skipped} baris bermasalah tidak disimpan; perbaiki alasannya lalu validasi ulang.`
      : "Impor selesai. Semua produk baru masuk Draft dan menunggu moderasi Admin." });
  } catch (error) {
    // If the transaction wrapper fails outside its callback, COMMIT may have
    // succeeded while its acknowledgement was lost. Keep the media in that
    // indeterminate case so a committed listing cannot reference a deleted key.
    const knownNoCommitFailure = error instanceof BulkImportRowError
      || (error instanceof Error && error.message === "UNAUTHENTICATED");
    const transactionOutcomeUnknown = databaseWriteAttempted && !knownNoCommitFailure;
    const cleanupResults = transactionOutcomeUnknown
      ? []
      : await Promise.allSettled(uploadedKeys.map((key) => deleteListingImage(key)));
    const cleanupFailed = cleanupResults.some((result) => result.status === "rejected");
    if (cleanupFailed) console.error("Seller CSV import rollback could not clean all newly uploaded images", { failed: cleanupResults.filter((result) => result.status === "rejected").length });
    if (transactionOutcomeUnknown) {
      return NextResponse.json({ error: "Hasil impor belum dapat dipastikan. Foto sementara dipertahankan; segarkan halaman dan periksa daftar produk sebelum mencoba lagi.", outcomeUnknown: true }, { status: 503 });
    }
    if (error instanceof BulkImportRowError) {
      if (isSellerCatalogWriteGrantUnavailable(error.cause)) {
        return NextResponse.json({ error: cleanupFailed ? "Impor dibatalkan, tetapi sebagian foto sementara belum berhasil dibersihkan. Hubungi admin." : "Penyimpanan katalog massal belum diizinkan pada lingkungan ini.", rowNumber: error.rowNumber }, { status: 503 });
      }
      const mapped = failure(error.cause);
      return NextResponse.json({ error: cleanupFailed ? "Impor dibatalkan, tetapi sebagian foto sementara belum berhasil dibersihkan. Hubungi admin." : mapped.message, rowNumber: error.rowNumber }, { status: mapped.status });
    }
    const message = error instanceof Error ? error.message : "";
    if (message === "REQUEST_BODY_TOO_LARGE") return NextResponse.json({ error: "CSV maksimal 2 MB dan total foto maksimal 20 MB." }, { status: 413 });
    if (message === "INVALID_MULTIPART_REQUEST") return NextResponse.json({ error: "Formulir CSV tidak valid." }, { status: 400 });
    if (message === "UNAUTHENTICATED") return NextResponse.json({ error: "Silakan masuk kembali." }, { status: 401 });
    const status = message === "FORBIDDEN" ? 403 : message === "STORE_NOT_ACTIVE" ? 409 : message === "INVALID_IMAGE_CONTENT" || message === "CSV_IMAGE_FILE_MISSING" || message === "CSV_IMAGE_UPLOAD_KEY_MISSING" ? 422 : 500;
    const errorMessage = cleanupFailed
      ? "Impor dibatalkan, tetapi sebagian foto sementara belum berhasil dibersihkan. Hubungi admin."
      : message === "FORBIDDEN" ? "Akun ini tidak memiliki akses katalog untuk toko yang dipilih."
        : message === "STORE_NOT_ACTIVE" ? "Toko belum aktif."
          : message === "INVALID_IMAGE_CONTENT" ? "Isi salah satu file bukan gambar JPG, PNG, atau WebP valid."
          : message === "CSV_IMAGE_FILE_MISSING" || message === "CSV_IMAGE_UPLOAD_KEY_MISSING" ? "File foto yang disebut CSV tidak tersedia. Pilih ulang foto dan validasi kembali."
              : "Impor CSV gagal. Tidak ada perubahan listing yang disimpan.";
    return NextResponse.json({ error: errorMessage }, { status });
  }
}

