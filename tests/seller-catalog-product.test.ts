import assert from "node:assert/strict";
import test from "node:test";
import { isSellerCatalogWriteGrantUnavailable, parseSellerCatalogProduct, validateSellerCatalogProduct } from "../src/lib/seller-catalog-product";

const valid = {
  storeId: "d77d5125-2933-4e73-936f-f45538a1e9d7", title: "Diecast model", description: "", category: "Diecast",
  sku: "DIECAST-001", condition: "new", price: "250000", currency: "IDR", stock: "1",
};

test("accepts a bounded catalog product payload and normalizes optional fields", () => {
  assert.deepEqual(parseSellerCatalogProduct(valid), { ...valid, brand: "", details: "", series: "", model: "", year: "" });
});

test("rejects malformed, oversized, unsupported, and non-canonical numeric fields", () => {
  for (const value of [null, [], { ...valid, storeId: "not-a-uuid" }, { ...valid, sku: "bad sku" }, { ...valid, price: "01" }, { ...valid, stock: "100001" }, { ...valid, currency: "EUR" }, { ...valid, condition: "damaged" }, { ...valid, details: "x".repeat(5001) }, { ...valid, year: "20244" }]) {
    assert.equal(parseSellerCatalogProduct(value), null);
  }
});

test("reports the exact invalid product field for bulk CSV preview", () => {
  assert.deepEqual(validateSellerCatalogProduct({ ...valid, year: "20244" }), [
    { field: "year", message: "Tahun harus kosong atau tepat empat digit." },
  ]);
  assert.equal(validateSellerCatalogProduct({ ...valid, stock: "100001" })[0]?.field, "stock");
  assert.equal(validateSellerCatalogProduct({ ...valid, sku: "invalid sku" })[0]?.field, "sku");
});

test("identifies only the missing catalog RPC grant as an unavailable integration", () => {
  assert.equal(isSellerCatalogWriteGrantUnavailable({ code: "42501", message: "permission denied for function public.seller_bulk_upsert_listing" }), true);
  assert.equal(isSellerCatalogWriteGrantUnavailable({ code: "42501", message: "permission denied for function seller_bulk_upsert_listing" }), true);
  assert.equal(isSellerCatalogWriteGrantUnavailable({ code: "42501", message: "FORBIDDEN" }), false);
  assert.equal(isSellerCatalogWriteGrantUnavailable({ code: "23505", message: "permission denied for function seller_bulk_upsert_listing" }), false);
});

