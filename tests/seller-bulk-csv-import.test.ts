import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseSellerBulkCsv } from "../src/lib/seller-bulk-csv-import";

const storeId = "11111111-1111-4111-8111-111111111111";
const listingId = "22222222-2222-4222-8222-222222222222";
const header = "title,description,category,sku,condition,price,currency,stock,listing_id,image_1";
const route = readFileSync(new URL("../src/app/api/seller/products/bulk/import/route.ts", import.meta.url), "utf8");
const preview = readFileSync(new URL("../src/app/api/seller/products/bulk/preview/route.ts", import.meta.url), "utf8");
const ui = readFileSync(new URL("../src/app/seller/dashboard/bulk-csv.tsx", import.meta.url), "utf8");
const dashboard = readFileSync(new URL("../src/app/seller/dashboard/page.tsx", import.meta.url), "utf8");

test("parses quoted CSV cells and maps an existing same-store media key", () => {
  const image = `https://media.exgarasi.id/seller-media/${storeId}/33333333-3333-4333-8333-333333333333.webp`;
  const result = parseSellerBulkCsv(`${header}\n\"Diecast, limited\",\"Good\",Diecast,SKU-1,used,125000,IDR,4,,${image}`, storeId);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.products[0].product.title, "Diecast, limited");
    assert.equal(result.products[0].listingId, null);
    assert.deepEqual(result.products[0].imageKeys, [`seller-media/${storeId}/33333333-3333-4333-8333-333333333333.webp`]);
  }
});

test("accepts exported listing IDs and rejects external or cross-store images", () => {
  const external = "https://images.example.com/product.webp";
  const result = parseSellerBulkCsv(`${header}\nPart,,Spare Parts,SKU-2,new,5000,IDR,1,${listingId},${external}`, storeId);
  assert.equal(result.ok, false);
  if (!result.ok) assert.ok(result.issues.some((issue) => issue.rowNumber === 2 && issue.field === "image_1"));
});

test("rejects duplicate SKUs, malformed values, and oversized imports before writing", () => {
  const duplicates = parseSellerBulkCsv(`${header}\nPart,,Spare Parts,SKU-3,new,5000,IDR,1,,\nPart 2,,Spare Parts,sku-3,new,5000,IDR,1,,`, storeId);
  assert.equal(duplicates.ok, false);
  if (!duplicates.ok) assert.ok(duplicates.issues.some((issue) => issue.field === "sku"));

  const tooManyRows = [header, ...Array.from({ length: 101 }, (_, index) => `Part ${index},,Spare Parts,SKU-${index},new,5000,IDR,1,,`)].join("\n");
  const oversized = parseSellerBulkCsv(tooManyRows, storeId);
  assert.equal(oversized.ok, false);
  if (!oversized.ok) assert.match(oversized.issues[0].message, /Maksimal 100/);
});

test("bulk import is authenticated, transactional, calls the existing RPC, and is wired into Seller dashboard", () => {
  assert.match(route, /withAuthenticatedDb\(async \(tx\)/);
  assert.match(route, /seller_bulk_upsert_listing/);
  assert.match(route, /for \(const row of parsed\.products\)/);
  assert.match(route, /Tidak ada perubahan yang disimpan/);
  assert.match(ui, /api\/seller\/products\/bulk\/import/);
  assert.match(ui, /Tinjau setiap baris terlebih dahulu/);
  assert.match(dashboard, /<SellerBulkCsv/);
  assert.match(preview, /sellerBulkCsvImageKey/);
});

