import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseSellerListingEditInput } from "../src/lib/seller-listing-edit";
import { classifySellerImageUploadOutcome, validateSellerImageSelection } from "../src/lib/seller-image-upload";
import { listingImageSortOrders } from "../src/lib/listing-image-order";

const listingsPage = readFileSync(new URL("../src/app/seller/listings/page.tsx", import.meta.url), "utf8");
const editPage = readFileSync(new URL("../src/app/seller/listings/[listingId]/edit/page.tsx", import.meta.url), "utf8");
const updateRoute = readFileSync(new URL("../src/app/api/seller/listings/[listingId]/route.ts", import.meta.url), "utf8");
const imageRoute = readFileSync(new URL("../src/app/api/seller/listings/[listingId]/images/route.ts", import.meta.url), "utf8");
const catalogPage = readFileSync(new URL("../src/app/seller/catalog-products/new/page.tsx", import.meta.url), "utf8");

const valid = { sellerSku: "EXGM-001", title: "Miniature Classic Car", description: "Diecast 1:64", condition: "new", priceAmount: "250000", stock: "3" };

test("seller listing edit accepts a valid price, SKU and physical stock", () => {
  assert.deepEqual(parseSellerListingEditInput(valid), { ...valid, stock: 3 });
});

test("seller listing edit rejects malformed identifiers, money, stock, and oversized text", () => {
  for (const value of [
    { ...valid, sellerSku: "bad sku" },
    { ...valid, title: "x" },
    { ...valid, description: "x".repeat(5001) },
    { ...valid, priceAmount: "0" },
    { ...valid, priceAmount: "9223372036854775808" },
    { ...valid, stock: "0" },
    { ...valid, stock: "100001" },
    { ...valid, condition: "damaged" },
  ]) assert.equal(parseSellerListingEditInput(value), null);
});

test("seller listings expose edit only to listing managers", () => {
  assert.match(listingsPage, /Edit produk/);
  assert.match(listingsPage, /Boolean\(row\.can_manage_listing\)/);
  assert.match(editPage, /sm\.member_role in \('owner','manager','catalog'\)/);
  assert.match(editPage, /s\.owner_user_id=/);
  assert.match(editPage, /from public\.listing_images li/);
  assert.match(editPage, /resolvePublicImageUrl/);
});

test("edit API uses the existing ownership-checked RPC and maps reserved-stock conflicts", () => {
  assert.match(updateRoute, /public\.update_seller_catalog_listing\(/);
  assert.match(updateRoute, /STOCK_BELOW_RESERVED/);
  assert.match(updateRoute, /readSellerJsonBody\(request, 16 \* 1024\)/);
});

test("existing photo uploads remain bounded, seller-scoped and cap galleries at five", () => {
  assert.match(imageRoute, /MAX_FILES = 5/);
  assert.match(imageRoute, /l\.status <> 'archived'/);
  assert.match(imageRoute, /sm\.member_role in \('owner','manager','catalog'\)/);
  assert.match(imageRoute, /image_count\) \+ files\.length > MAX_FILES/);
  assert.match(imageRoute, /for update of l/);
  assert.match(imageRoute, /listingImageSortOrders\(Number\(countRows\[0\]/);
  assert.match(imageRoute, /sortOrders\[index\]/);
});

test("photo upload validation reports gallery, type, per-file and aggregate limits without truncating selections", () => {
  const valid = { type: "image/jpeg", size: 1024 };
  assert.equal(validateSellerImageSelection([valid, valid], 2), null);
  assert.match(validateSellerImageSelection([valid, valid], 4) ?? "", /maksimal 1 foto lagi/);
  assert.match(validateSellerImageSelection([valid], 5) ?? "", /batas 5 foto/);
  assert.match(validateSellerImageSelection([{ type: "image/gif", size: 1024 }], 0) ?? "", /JPG, PNG, atau WebP/);
  assert.match(validateSellerImageSelection([{ type: "image/png", size: 8 * 1024 * 1024 + 1 }], 0) ?? "", /maksimal 8 MB/);
  assert.match(validateSellerImageSelection([{ type: "image/png", size: 0 }], 0) ?? "", /lebih dari 0/);
  assert.match(validateSellerImageSelection([
    { type: "image/png", size: 7 * 1024 * 1024 },
    { type: "image/png", size: 7 * 1024 * 1024 },
    { type: "image/png", size: 7 * 1024 * 1024 },
  ], 0) ?? "", /Total ukuran.*20 MB/);
});

test("photo upload sort order is allocated from the count rechecked under the listing lock", () => {
  assert.deepEqual(listingImageSortOrders(2, 3), [2, 3, 4]);
  assert.equal(listingImageSortOrders(4, 2), null);
  assert.equal(listingImageSortOrders(-1, 1), null);
  assert.equal(listingImageSortOrders(0, 0), null);
});

test("unknown upload outcomes require reconciliation while parsed HTTP failures remain actionable", () => {
  assert.deepEqual(classifySellerImageUploadOutcome({ status: null, bodyParsed: false, ok: false }), { kind: "unknown" });
  assert.deepEqual(classifySellerImageUploadOutcome({ status: 201, bodyParsed: false, ok: true }), { kind: "unknown" });
  assert.deepEqual(classifySellerImageUploadOutcome({ status: 201, bodyParsed: true, ok: true }), { kind: "unknown" });
  assert.deepEqual(classifySellerImageUploadOutcome({ status: 409, bodyParsed: true, ok: false, error: "Galeri penuh" }), { kind: "failure", message: "Galeri penuh" });
  assert.deepEqual(classifySellerImageUploadOutcome({ status: 201, bodyParsed: true, ok: true, uploaded: 2 }), { kind: "success", uploaded: 2 });
  const form = readFileSync(new URL("../src/app/seller/listings/[listingId]/edit/seller-listing-edit-form.tsx", import.meta.url), "utf8");
  assert.match(form, /setUploadOutcomeUnknown\(true\)/);
  assert.match(form, /Muat ulang halaman dan periksa galeri/);
  assert.match(form, /disabled=\{busy !== null \|\| uploadOutcomeUnknown/);
  assert.match(form, /window\.location\.reload\(\)/);
});

test("listing save and image upload can be retried independently with clear pending states", () => {
  const form = readFileSync(new URL("../src/app/seller/listings/[listingId]/edit/seller-listing-edit-form.tsx", import.meta.url), "utf8");
  assert.match(form, /async function submit/);
  assert.match(form, /async function uploadImages/);
  assert.match(form, /Pilihan foto tetap tersedia/);
  assert.match(form, /Mengunggah foto…/);
  assert.match(form, /Menyimpan produk…/);
  assert.doesNotMatch(form, /setImages\(Array\.from\(e\.target\.files[\s\S]{0,100}\.slice\(/);
});

test("catalog creation explains the active Admin-category prerequisite", () => {
  assert.match(catalogPage, /Belum ada kategori katalog aktif/);
  assert.match(catalogPage, /admin\.exgarasi\.id\/admin\/categories/);
});
