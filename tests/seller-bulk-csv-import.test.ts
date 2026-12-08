import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildSellerBulkCsvImportBatches, downloadSellerGoogleDriveImage, isAllowedSellerBulkCsvStoreAccess, isSellerBulkImportOutcomeUnknown, parseSellerBulkCsv, resolveSellerBulkCsvImageRefs, sellerBulkCsvExportValues, sellerBulkCsvGoogleDriveFileId, sellerBulkCsvSelectionError, validateSellerBulkCsvImageFiles, SELLER_BULK_CSV_EXPORT_HEADERS, SELLER_BULK_CSV_IMPORT_BATCH_MAX_DRIVE_IMAGES, SELLER_BULK_CSV_IMPORT_BATCH_MAX_IMAGE_FILES, SELLER_BULK_CSV_MAX_DRIVE_IMAGES, SELLER_BULK_CSV_MAX_IMAGE_FILES } from "../src/lib/seller-bulk-csv-import";

const storeId = "11111111-1111-4111-8111-111111111111";
const categoryId = "43ca08e0-36d7-460b-a035-b0f30b0b1f8c";
const header = "title,description,category_id,category,sku,condition,price,currency,stock,image_1";
const route = readFileSync(new URL("../src/app/api/seller/products/bulk/import/route.ts", import.meta.url), "utf8");
const preview = readFileSync(new URL("../src/app/api/seller/products/bulk/preview/route.ts", import.meta.url), "utf8");
const helper = readFileSync(new URL("../src/lib/seller-bulk-csv-import.ts", import.meta.url), "utf8");
const exportRoute = readFileSync(new URL("../src/app/api/seller/products/bulk/export/route.ts", import.meta.url), "utf8");
const createRoute = readFileSync(new URL("../src/app/api/seller/catalog-products/route.ts", import.meta.url), "utf8");
const ui = readFileSync(new URL("../src/app/seller/dashboard/bulk-csv.tsx", import.meta.url), "utf8");
const dashboard = readFileSync(new URL("../src/app/seller/dashboard/page.tsx", import.meta.url), "utf8");
const template = readFileSync(new URL("../public/templates/exgarasi-products-template.csv", import.meta.url), "utf8");

test("parses quoted CSV cells and maps an existing same-store media key", () => {
  const image = `https://media.exgarasi.id/seller-media/${storeId}/33333333-3333-4333-8333-333333333333.webp`;
  const result = parseSellerBulkCsv(`${header}\n\"Diecast, limited\",\"Good\",${categoryId},Diecast,SKU-1,used,125000,IDR,4,${image}`, storeId);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.products[0].product.title, "Diecast, limited");
    assert.deepEqual(result.products[0].imageRefs, [{ kind: "existing", value: `seller-media/${storeId}/33333333-3333-4333-8333-333333333333.webp` }]);
  }
});

test("maps uploaded image filenames to one product and rejects missing or reused names", () => {
  const csv = `${header}\nPart,,${categoryId},Spare Parts,SKU-10,new,5000,IDR,1,front.webp`;
  const mapped = parseSellerBulkCsv(csv, storeId, undefined, new Set(["front.webp"]));
  assert.equal(mapped.ok, true);
  if (mapped.ok) assert.deepEqual(mapped.products[0].imageRefs, [{ kind: "upload", value: "front.webp" }]);
  assert.throws(() => resolveSellerBulkCsvImageRefs([{ kind: "upload", value: "front.webp" }], new Map()), /CSV_IMAGE_UPLOAD_KEY_MISSING/);
  assert.deepEqual(resolveSellerBulkCsvImageRefs([{ kind: "existing", value: `seller-media/${storeId}/33333333-3333-4333-8333-333333333333.webp` }], new Map()), [`seller-media/${storeId}/33333333-3333-4333-8333-333333333333.webp`]);

  const missing = parseSellerBulkCsv(csv, storeId);
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.ok(missing.issues.some((issue) => issue.field === "image_1"));

  const reused = parseSellerBulkCsv(`${header}\nPart,,${categoryId},Spare Parts,SKU-10,new,5000,IDR,1,front.webp\nPart 2,,${categoryId},Spare Parts,SKU-11,new,5000,IDR,1,front.webp`, storeId, undefined, new Set(["front.webp"]));
  assert.equal(reused.ok, false);
  if (!reused.ok) assert.ok(reused.issues.some((issue) => /satu produk/.test(issue.message)));
});

test("keeps valid rows importable while isolating invalid rows and the total upload photo cap", () => {
  const invalidTitle = "X".repeat(181);
  const partial = parseSellerBulkCsv(
    `${header}\nValid,,${categoryId},Diecast,SKU-PARTIAL-1,new,5000,IDR,1,\n${invalidTitle},,${categoryId},Diecast,SKU-PARTIAL-2,new,5000,IDR,1,`,
    storeId,
  );
  assert.equal(partial.ok, false);
  assert.deepEqual(partial.products?.map((product) => product.rowNumber), [2]);
  assert.ok(partial.issues.some((issue) => issue.rowNumber === 3));

  const rows = Array.from({ length: 41 }, (_, index) => {
    const images = Array.from({ length: 5 }, (_, imageIndex) => `https://drive.google.com/file/d/UniqueDrive${String(index).padStart(2, "0")}${imageIndex}Ab/view`);
    return `Product ${index},,${categoryId},Diecast,SKU-BATCH-${index},new,5000,IDR,1,${images.join(",")}`;
  });
  const fiveImageHeader = `${header},image_2,image_3,image_4,image_5`;
  const capped = parseSellerBulkCsv([fiveImageHeader, ...rows].join("\n"), storeId);
  assert.equal(capped.ok, false);
  assert.equal(capped.products?.length, 40);
  assert.ok(capped.issues.some((issue) => issue.rowNumber === 42 && /tautan Google Drive per proses upload/.test(issue.message)));
});

test("accepts only supported public Google Drive image link formats and maps them to uploaded keys", () => {
  const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
  assert.equal(sellerBulkCsvGoogleDriveFileId(`https://docs.google.com/uc?export=download&id=${id}`), id);
  assert.equal(sellerBulkCsvGoogleDriveFileId(`https://drive.google.com/file/d/${id}/view`), id);
  assert.equal(sellerBulkCsvGoogleDriveFileId(`https://drive.google.com/file/d/${id}/preview`), id);
  assert.equal(sellerBulkCsvGoogleDriveFileId(`https://drive.google.com.evil.test/uc?export=download&id=${id}`), null);
  assert.equal(sellerBulkCsvGoogleDriveFileId(`http://drive.google.com/uc?export=download&id=${id}`), null);
  assert.equal(sellerBulkCsvGoogleDriveFileId(`https://user@drive.google.com/uc?export=download&id=${id}`), null);

  const csv = `${header}\nPart,,${categoryId},Spare Parts,SKU-DRIVE,new,5000,IDR,1,https://docs.google.com/uc?export=download&id=${id}`;
  const parsed = parseSellerBulkCsv(csv, storeId);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.deepEqual(parsed.products[0].imageRefs, [{ kind: "google-drive", value: id }]);
    assert.deepEqual(resolveSellerBulkCsvImageRefs(parsed.products[0].imageRefs, new Map(), new Map([[id, "seller-media/key.png"]])), ["seller-media/key.png"]);
  }
  const reused = parseSellerBulkCsv(`${header}\nPart,,${categoryId},Spare Parts,SKU-DRIVE1,new,5000,IDR,1,https://docs.google.com/uc?export=download&id=${id}\nPart 2,,${categoryId},Spare Parts,SKU-DRIVE2,new,5000,IDR,1,https://drive.google.com/file/d/${id}/view`, storeId);
  assert.equal(reused.ok, false);
  if (!reused.ok) assert.ok(reused.issues.some((issue) => /sudah dipetakan/.test(issue.message)));
});

test("downloads Google Drive image bytes only through bounded allowlisted HTTPS redirects", async () => {
  const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
  const png = new Uint8Array(33);
  png.set([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a], 0);
  png.set([0,0,0,13], 8);
  png.set([0x49,0x48,0x44,0x52], 12);
  png.set([0,0,0,1,0,0,0,1], 16);
  const requests: string[] = [];
  const image = await downloadSellerGoogleDriveImage(id, async (input) => {
    requests.push(String(input));
    return new Response(png, { status: 200, headers: { "content-type": "image/png" } });
  });
  assert.equal(requests.length, 1);
  assert.match(requests[0], /^https:\/\/drive\.google\.com\/uc\?export=download&id=/);
  assert.equal(image.mime, "image/png");
  assert.equal(image.extension, "png");

  let redirectRequests = 0;
  await assert.rejects(() => downloadSellerGoogleDriveImage(id, async () => {
    redirectRequests += 1;
    return new Response(null, { status: 302, headers: { location: "https://example.com/private" } });
  }), /GOOGLE_DRIVE_IMAGE_UNAVAILABLE/);
  assert.equal(redirectRequests, 1);
  await assert.rejects(() => downloadSellerGoogleDriveImage(id, async () => new Response("<html>login</html>", {
    status: 200, headers: { "content-type": "text/html" },
  })), /GOOGLE_DRIVE_IMAGE_UNAVAILABLE/);
  await assert.rejects(() => downloadSellerGoogleDriveImage(id, async () => new Response(null, {
    status: 200, headers: { "content-type": "image/png", "content-length": String(8 * 1024 * 1024 + 1) },
  })), /GOOGLE_DRIVE_IMAGE_TOO_LARGE/);

  const expiredBatch = new AbortController();
  expiredBatch.abort();
  await assert.rejects(() => downloadSellerGoogleDriveImage(id, async () => {
    throw new DOMException("Aborted", "AbortError");
  }, expiredBatch.signal), /GOOGLE_DRIVE_BATCH_TIMEOUT/);
});

test("accepts 200 Drive photo URLs in one upload and partitions them into bounded request batches", () => {
  assert.equal(SELLER_BULK_CSV_MAX_DRIVE_IMAGES, 200);
  assert.equal(SELLER_BULK_CSV_MAX_IMAGE_FILES, 200);
  assert.equal(SELLER_BULK_CSV_IMPORT_BATCH_MAX_DRIVE_IMAGES, 10);
  assert.equal(SELLER_BULK_CSV_IMPORT_BATCH_MAX_IMAGE_FILES, 100);
  const imageHeader = `${header},image_2,image_3,image_4,image_5`;
  const rows = Array.from({ length: 40 }, (_, index) => {
    const images = Array.from({ length: 5 }, (_, imageIndex) => {
      const id = `DriveFile-${String(index).padStart(2, "0")}-${imageIndex}-${"x".repeat(10)}`;
      return `https://drive.google.com/uc?export=download&id=${id}`;
    });
    return `Part ${index},,${categoryId},Diecast,SKU-DRIVE-${index},new,5000,IDR,1,${images.join(",")}`;
  });
  const csv = [imageHeader, ...rows].join("\n");
  const parsed = parseSellerBulkCsv(csv, storeId);
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.equal(parsed.products.length, 40);
  const batches = buildSellerBulkCsvImportBatches(csv, rows.map((_, index) => index + 2), new Map());
  assert.equal(batches.length, 20);
  assert.equal(batches.reduce((sum, batch) => sum + batch.driveCount, 0), 200);
  for (const batch of batches) {
    assert.equal(batch.driveCount, 10);
    assert.equal(batch.sourceRowNumbers.length, 2);
    const parsedBatch = parseSellerBulkCsv(batch.csv, storeId);
    assert.equal(parsedBatch.ok, true);
    if (parsedBatch.ok) assert.equal(parsedBatch.products.length, 2);
  }
});

test("Seller CSV export keeps each required and optional value under its matching header", () => {
  const images = ["IMG1", "IMG2", "IMG3", "IMG4", "IMG5"];
  assert.deepEqual([...SELLER_BULK_CSV_EXPORT_HEADERS], [
    "title", "category_id", "sku", "condition", "price", "currency", "stock", "description", "details", "category",
    "brand", "series", "model", "year", "image_1", "image_2", "image_3", "image_4", "image_5",
  ]);
  const values = sellerBulkCsvExportValues({
    title: "TITLE", category_id: "CATEGORY_ID", sku: "SKU", condition: "CONDITION", price: "PRICE",
    currency: "CURRENCY", stock: "STOCK", description: "DESCRIPTION", details: "DETAILS", category: "CATEGORY",
    brand: "BRAND", series: "SERIES", model: "MODEL", year: "YEAR",
  }, images);
  assert.equal(values.length, SELLER_BULK_CSV_EXPORT_HEADERS.length);
  assert.deepEqual(SELLER_BULK_CSV_EXPORT_HEADERS.map((header, index) => [header, values[index]]), [
    ["title", "TITLE"], ["category_id", "CATEGORY_ID"], ["sku", "SKU"], ["condition", "CONDITION"],
    ["price", "PRICE"], ["currency", "CURRENCY"], ["stock", "STOCK"], ["description", "DESCRIPTION"],
    ["details", "DETAILS"], ["category", "CATEGORY"], ["brand", "BRAND"], ["series", "SERIES"],
    ["model", "MODEL"], ["year", "YEAR"], ["image_1", "IMG1"], ["image_2", "IMG2"],
    ["image_3", "IMG3"], ["image_4", "IMG4"], ["image_5", "IMG5"],
  ]);
});

test("validates uploaded media by bounded safe filename, size and image magic", async () => {
  const png = new Uint8Array(33);
  png.set([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a], 0);
  png.set([0,0,0,13], 8);
  png.set([0x49,0x48,0x44,0x52], 12);
  png.set([0,0,0,1,0,0,0,1], 16);
  const valid = new File([png], "front.png", { type: "text/plain" });
  const checked = await validateSellerBulkCsvImageFiles([valid]);
  assert.equal(checked.issues.length, 0);
  assert.equal(checked.filesByName.has("front.png"), true);

  const traversal = new File([png], "../front.png", { type: "image/png" });
  const fakeImage = new File(["not an image"], "fake.png", { type: "image/png" });
  const invalid = await validateSellerBulkCsvImageFiles([traversal, fakeImage]);
  assert.ok(invalid.issues.some((issue) => /nama sederhana/.test(issue.message)));
  assert.ok(invalid.issues.some((issue) => /bukan gambar/.test(issue.message)));

  const tooMany = await validateSellerBulkCsvImageFiles(Array.from({ length: 101 }, (_, index) => new File([png], `image-${index}.png`)));
  assert.equal(tooMany.filesByName.size, 0);
  assert.match(tooMany.issues[0]?.message ?? "", /maksimal 100 foto/);
});

test("authorizes an owner despite conflicting member role and denies non-catalog roles", () => {
  assert.equal(isAllowedSellerBulkCsvStoreAccess({ status: "active", isOwner: true, memberRole: "finance" }), true);
  assert.equal(isAllowedSellerBulkCsvStoreAccess({ status: "active", isOwner: false, memberRole: "catalog" }), true);
  assert.equal(isAllowedSellerBulkCsvStoreAccess({ status: "active", isOwner: false, memberRole: "finance" }), false);
  assert.equal(isAllowedSellerBulkCsvStoreAccess({ status: "inactive", isOwner: true, memberRole: "owner" }), false);
});

test("requires reconciliation when a bulk import response is lost or unreadable", () => {
  assert.equal(isSellerBulkImportOutcomeUnknown({ requestStarted: false, responseParsed: false }), false);
  assert.equal(isSellerBulkImportOutcomeUnknown({ requestStarted: true, responseParsed: true }), false);
  assert.equal(isSellerBulkImportOutcomeUnknown({ requestStarted: true, responseParsed: false }), true);
  assert.equal(isSellerBulkImportOutcomeUnknown({ requestStarted: false, responseParsed: true, serverReportedUnknown: true }), true);
});

test("CSV and photo selectors reject files chosen in the wrong control with clear guidance", () => {
  assert.equal(sellerBulkCsvSelectionError({ name: "products.csv", size: 256 }, "csv"), null);
  assert.match(sellerBulkCsvSelectionError({ name: "products.csv", size: 256 }, "image") ?? "", /kolom File CSV, bukan Foto produk/);
  assert.match(sellerBulkCsvSelectionError({ name: "image.txt", size: 256 }, "image") ?? "", /JPG, PNG, atau WebP/);
  assert.match(sellerBulkCsvSelectionError({ name: "products.txt", size: 256 }, "csv") ?? "", /bukan CSV/);
});

test("rejects existing-listing updates and external or cross-store images", () => {
  const external = "https://images.example.com/product.webp";
  const update = parseSellerBulkCsv(`listing_id,${header}\n22222222-2222-4222-8222-222222222222,Part,,${categoryId},Spare Parts,SKU-2,new,5000,IDR,1,`, storeId);
  assert.equal(update.ok, false);
  if (!update.ok) assert.match(update.issues[0].message, /Kolom tidak dikenal/);

  const result = parseSellerBulkCsv(`${header}\nPart,,${categoryId},Spare Parts,SKU-3,new,5000,IDR,1,${external}`, storeId);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(result.issues.some((issue) => issue.rowNumber === 2 && issue.field === "image_1"));
    assert.ok(result.issues.some((issue) => /Google Drive/.test(issue.message)));
  }
});

test("accepts supported Google Drive URLs during preview without fetching them", () => {
  assert.match(preview, /sellerBulkCsvGoogleDriveFileId/);
  assert.match(preview, /format tautan saja/);
  assert.doesNotMatch(preview, /downloadSellerGoogleDriveImage/);
});

test("rejects duplicate SKUs, malformed values, and oversized imports before writing", () => {
  const duplicates = parseSellerBulkCsv(`${header}\nPart,,${categoryId},Spare Parts,SKU-3,new,5000,IDR,1,\nPart 2,,${categoryId},Spare Parts,sku-3,new,5000,IDR,1,`, storeId);
  assert.equal(duplicates.ok, false);
  if (!duplicates.ok) assert.ok(duplicates.issues.some((issue) => issue.field === "sku"));

  const tooManyRows = [header, ...Array.from({ length: 101 }, (_, index) => `Part ${index},,${categoryId},Spare Parts,SKU-${index},new,5000,IDR,1,`)].join("\n");
  const oversized = parseSellerBulkCsv(tooManyRows, storeId);
  assert.equal(oversized.ok, false);
  if (!oversized.ok) assert.match(oversized.issues[0].message, /Maksimal 100/);
});

test("bulk import is authenticated, transactional, calls the existing RPC, and is wired into Seller dashboard", () => {
  assert.match(route, /withAuthenticatedDb\(async \(tx\)/);
  assert.match(route, /seller_bulk_upsert_listing/);
  assert.match(route, /const rowIssues: SellerBulkCsvIssue\[\] = \(parsed\.ok \? \[\] : \[\.\.\.parsed\.issues\]\)\.map/);
  assert.match(route, /let eligibleProducts = parsedProducts\.filter/);
  assert.match(route, /existingRows = await tx`select seller_sku from public\.listings where store_id=/);
  assert.match(route, /rowIssues\.push\(\{ rowNumber, field: "images", message: failure\(error\)\.message \}\)/);
  assert.match(route, /eligibleProducts = eligibleProducts\.filter\(\(row\) => row\.rowNumber !== rowNumber\)/);
  assert.match(route, /uploadListingImage/);
  assert.match(route, /deleteListingImage\(key\)/);
  assert.match(route, /fileNamesToUpload/);
  assert.ok(route.indexOf("const storeAccess =") < route.indexOf("await uploadListingImage("), "store authorization must precede R2 writes");
  assert.match(route, /Promise\.allSettled\(uploadedKeys\.map\(\(key\) => deleteListingImage\(key\)\)\)/);
  assert.match(route, /cleanupFailed \? "Impor dibatalkan, tetapi sebagian foto sementara belum berhasil dibersihkan/);
  assert.match(route, /let databaseWriteAttempted = false/);
  assert.match(route, /const knownNoCommitFailure = error instanceof BulkImportRowError/);
  assert.match(route, /error\.message === "UNAUTHENTICATED"/);
  assert.match(route, /const transactionOutcomeUnknown = databaseWriteAttempted && !knownNoCommitFailure/);
  assert.match(route, /transactionOutcomeUnknown\s*\?\s*\[\]/);
  assert.match(route, /Hasil impor belum dapat dipastikan\. Foto sementara dipertahankan/);
  assert.match(route, /outcomeUnknown:\s*true/);
  assert.match(ui, /data\.outcomeUnknown === true/);
  assert.match(ui, /setImportOutcomeUnknown\(true\)/);
  assert.match(ui, /requestStarted = true/);
  assert.match(ui, /responseParsed = true/);
  assert.match(ui, /isSellerBulkImportOutcomeUnknown\(\{ requestStarted, responseParsed \}\)/);
  assert.match(ui, /disabled=\{!file \|\| !storeId \|\| busy \|\| importOutcomeUnknown\}/);
  assert.match(ui, /disabled:cursor-not-allowed/);
  assert.match(ui, /AbortSignal\.timeout\(30_000\)/);
  assert.match(ui, /Pilih CSV terlebih dahulu untuk mengaktifkan validasi/);
  assert.match(ui, /tautan unduh Google Drive publik/);
  assert.match(ui, /Tautan Drive privat/);
  assert.match(ui, /200 tautan Drive/);
  assert.match(ui, /maksimal 10 tautan per batch/);
  assert.match(ui, /20 MB total per validasi/);
  assert.match(ui, /Tiap batch impor maksimal 20 MB gabungan/);
  assert.match(ui, /buildSellerBulkCsvImportBatches/);
  assert.match(ui, /sourceRowNumbers/);
  assert.match(ui, /Wajib:/);
  assert.match(ui, /Opsional:/);
  assert.match(ui, /minimal satu foto/);
  assert.match(route, /sourceRowNumbers/);
  assert.match(route, /SELLER_BULK_CSV_IMPORT_BATCH_MAX_DRIVE_IMAGES/);
  assert.match(template, /^title,category_id,sku,condition,price,currency,stock,/);
  assert.match(exportRoute, /SELLER_BULK_CSV_EXPORT_HEADERS/);
  assert.match(exportRoute, /sellerBulkCsvExportValues\(\{/);
  assert.match(route, /downloadSellerGoogleDriveImage/);
  assert.match(route, /SELLER_BULK_CSV_DRIVE_BATCH_TIMEOUT_MS/);
  assert.match(route, /GOOGLE_DRIVE_BATCH_TIMEOUT/);
  assert.match(route, /imageKeysByDriveId/);
  assert.match(route, /resolveSellerBulkCsvImageRefs\(row\.imageRefs, imageKeysByName, imageKeysByDriveId\)/);
  assert.match(route, /totalImageBytes \+ image\.bytes\.byteLength > SELLER_BULK_CSV_MAX_IMAGE_BYTES/);
  assert.match(route, /GOOGLE_DRIVE_IMAGE_UNAVAILABLE/);
  assert.ok(route.indexOf("await uploadListingImage(") < route.indexOf("seller_bulk_upsert_listing"), "all uploaded objects must exist before RPC writes");
  assert.match(route, /null::uuid/);
  assert.match(route, /row\.categoryId/);
  assert.match(createRoute, /categoryId/);
  assert.match(createRoute, /c\.id=\$\{categoryId\}::uuid/);
  assert.match(route, /for \(const row of eligibleProducts\)/);
  assert.match(route, /CATEGORY_NOT_BUYER_VISIBLE/);
  assert.doesNotMatch(route, /c\.id::text=any\(\$\{categoryIds\}::text\[\]\)/, "category lookup must compare UUID to UUID without a text cast");
  assert.equal((route.match(/where c\.id=any\(\$\{categoryIds\}::uuid\[\]\) and c\.is_active and c\.vertical='automotive' and \(/g) ?? []).length, 2, "both import lookups must resolve exact active Buyer automotive UUIDs");
  assert.match(route, /Tidak ada perubahan yang disimpan/);
  assert.match(ui, /api\/seller\/products\/bulk\/import/);
  assert.match(ui, /CSV hanya membuat produk baru/);
  assert.match(ui, /preview\.summary\.valid > 0/);
  assert.match(ui, /baris bermasalah akan dilewati/);
  assert.match(ui, /Perbaiki baris berikut, lalu validasi ulang/);
  assert.match(dashboard, /<SellerBulkCsv/);
  assert.match(dashboard, /href="\/seller\/listings"/);
  assert.match(dashboard, /href="\/seller\/catalog-products\/new"/);
  assert.match(dashboard, /href="\/seller\/orders"/);
  assert.match(dashboard, /href="\/seller\/finance"/);
  assert.match(dashboard, /categories=\{catalogCategories/);
  assert.match(ui, /category_id,category/);
  assert.match(preview, /sellerBulkCsvImageKey/);
  assert.match(preview, /Buyer automotive yang aktif/);
  assert.match(preview, /const categoryIds = \[\.\.\.new Set\(rows\.map\(\(row\) => row\.data\.category_id\.toLowerCase\(\)\)\.filter\(\(id\) => UUID\.test\(id\)\)\)\]/);
  assert.match(preview, /where c\.id=any\(\$\{categoryIds\}::uuid\[\]\) and c\.is_active and c\.vertical='automotive' and \(/, "preview resolves exact category UUIDs from the active Buyer automotive set");
  assert.match(preview, /categoryById\.get\(d\.category_id\.toLowerCase\(\)\)/, "category UUIDs are resolved directly against the active Buyer category IDs");
  assert.match(preview, /tautan unduh publik Google Drive/);
  assert.match(preview, /imageValidation\.filesByName/);
  assert.match(preview, /SELLER_BULK_CSV_MAX_DRIVE_IMAGES/);
  assert.match(preview, /Simpan sisa baris pada file CSV terpisah/);
  assert.match(helper, /Simpan sisa baris pada file CSV terpisah/);
  assert.match(route, /listings\.push\(\{ rowNumber: row\.rowNumber, listingId: rows\[0\]\.listing_id \}\)/);
  assert.match(ui, /Lihat listing hasil impor untuk melengkapi detail/);
  assert.match(ui, /Foto produk valid yang dipetakan ikut diunggah/);
  assert.match(ui, /body\.append\("images", image, image\.name\)/);
  assert.match(ui, /function apiErrorMessage\(payload: unknown, fallback: string\)/);
  assert.match(ui, /Array\.isArray\(data\.issues\)/);
  assert.match(ui, /issue\.rowNumber/);
  assert.match(ui, /issue\.field/);
  assert.match(ui, /whitespace-pre-line/);
  assert.match(route, /as is_owner/);
  assert.match(route, /isAllowedSellerBulkCsvStoreAccess\(\{ status: storeAccess\[0\]\.status, isOwner: storeAccess\[0\]\.is_owner, memberRole: storeAccess\[0\]\.member_role \}\)/);
  assert.match(preview, /isAllowedSellerBulkCsvStoreAccess\(\{ status: storeAccess\[0\]\.status, isOwner: storeAccess\[0\]\.is_owner, memberRole: storeAccess\[0\]\.member_role \}\)/);
  assert.ok(route.indexOf("const storeAccess =") < route.indexOf("validateSellerBulkCsvImageFiles(imageFiles)"));
  assert.ok(route.indexOf("const storeAccess =") < route.indexOf("await uploadListingImage("));
  assert.ok(preview.indexOf("const storeAccess =") < preview.indexOf("validateSellerBulkCsvImageFiles(imageFiles)"));
  assert.match(ui, /href=\{`\/seller\/listings\/\$\{encodeURIComponent\(listing\.listingId\)\}\/edit`\}/);
  assert.match(exportRoute, /limit 100/i);
  assert.match(exportRoute, /vertical = 'automotive'/);
  assert.match(exportRoute, /as is_owner/);
  assert.match(exportRoute, /!access\[0\]\.is_owner && access\[0\]\.member_role/);
  assert.doesNotMatch(exportRoute, /const headers = \["listing_id"/);
});

