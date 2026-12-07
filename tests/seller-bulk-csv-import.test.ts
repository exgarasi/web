import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { isAllowedSellerBulkCsvStoreAccess, isSellerBulkImportOutcomeUnknown, parseSellerBulkCsv, resolveSellerBulkCsvImageRefs, validateSellerBulkCsvImageFiles } from "../src/lib/seller-bulk-csv-import";

const storeId = "11111111-1111-4111-8111-111111111111";
const categoryId = "43ca08e0-36d7-460b-a035-b0f30b0b1f8c";
const header = "title,description,category_id,category,sku,condition,price,currency,stock,image_1";
const route = readFileSync(new URL("../src/app/api/seller/products/bulk/import/route.ts", import.meta.url), "utf8");
const preview = readFileSync(new URL("../src/app/api/seller/products/bulk/preview/route.ts", import.meta.url), "utf8");
const exportRoute = readFileSync(new URL("../src/app/api/seller/products/bulk/export/route.ts", import.meta.url), "utf8");
const createRoute = readFileSync(new URL("../src/app/api/seller/catalog-products/route.ts", import.meta.url), "utf8");
const ui = readFileSync(new URL("../src/app/seller/dashboard/bulk-csv.tsx", import.meta.url), "utf8");
const dashboard = readFileSync(new URL("../src/app/seller/dashboard/page.tsx", import.meta.url), "utf8");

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

test("rejects existing-listing updates and external or cross-store images", () => {
  const external = "https://images.example.com/product.webp";
  const update = parseSellerBulkCsv(`listing_id,${header}\n22222222-2222-4222-8222-222222222222,Part,,${categoryId},Spare Parts,SKU-2,new,5000,IDR,1,`, storeId);
  assert.equal(update.ok, false);
  if (!update.ok) assert.match(update.issues[0].message, /Kolom tidak dikenal/);

  const result = parseSellerBulkCsv(`${header}\nPart,,${categoryId},Spare Parts,SKU-3,new,5000,IDR,1,${external}`, storeId);
  assert.equal(result.ok, false);
  if (!result.ok) assert.ok(result.issues.some((issue) => issue.rowNumber === 2 && issue.field === "image_1"));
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
  assert.ok(route.indexOf("await uploadListingImage(") < route.indexOf("seller_bulk_upsert_listing"), "all uploaded objects must exist before RPC writes");
  assert.match(route, /resolveSellerBulkCsvImageRefs\(row\.imageRefs, imageKeysByName\)/);
  assert.match(route, /null::uuid/);
  assert.match(route, /row\.categoryId/);
  assert.match(createRoute, /categoryId/);
  assert.match(createRoute, /c\.id=\$\{categoryId\}::uuid/);
  assert.match(route, /for \(const row of parsed\.products\)/);
  assert.match(route, /CATEGORY_NOT_BUYER_VISIBLE/);
  assert.match(route, /Tidak ada perubahan yang disimpan/);
  assert.match(ui, /api\/seller\/products\/bulk\/import/);
  assert.match(ui, /CSV hanya membuat produk baru/);
  assert.match(dashboard, /<SellerBulkCsv/);
  assert.match(dashboard, /href="\/seller\/listings"/);
  assert.match(dashboard, /href="\/seller\/catalog-products\/new"/);
  assert.match(dashboard, /href="\/seller\/orders"/);
  assert.match(dashboard, /href="\/seller\/finance"/);
  assert.match(dashboard, /categories=\{catalogCategories/);
  assert.match(ui, /category_id,category/);
  assert.match(preview, /sellerBulkCsvImageKey/);
  assert.match(preview, /Buyer automotive yang aktif/);
  assert.match(preview, /nama file foto yang dipilih bersama CSV/);
  assert.match(preview, /imageValidation\.filesByName/);
  assert.match(route, /listings\.push\(\{ rowNumber: row\.rowNumber, listingId: rows\[0\]\.listing_id \}\)/);
  assert.match(ui, /Lihat listing hasil impor untuk melengkapi detail/);
  assert.match(ui, /Foto yang dipetakan ikut diunggah/);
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
