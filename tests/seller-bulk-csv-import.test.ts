import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseSellerBulkCsv } from "../src/lib/seller-bulk-csv-import";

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
    assert.deepEqual(result.products[0].imageKeys, [`seller-media/${storeId}/33333333-3333-4333-8333-333333333333.webp`]);
  }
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
  assert.match(exportRoute, /limit 100/i);
  assert.match(exportRoute, /vertical = 'automotive'/);
  assert.doesNotMatch(exportRoute, /const headers = \["listing_id"/);
});
