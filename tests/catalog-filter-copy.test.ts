import test from "node:test";
import assert from "node:assert/strict";
import { getCatalogFilterCopy } from "../src/lib/catalog-filter-copy";

test("catalog filters provide Indonesian names and options", () => {
  const copy = getCatalogFilterCopy("id");
  assert.equal(copy.currency, "Mata uang");
  assert.equal(copy.availability, "Ketersediaan stok");
  assert.equal(copy.allTypes, "Semua jenis");
  assert.equal(copy.productTypes.find(item => item.value === "motorcycles")?.label, "Motor");
  assert.equal(copy.priceLowToHigh, "Harga terendah");
  assert.equal(copy.search, "Cari");
});

test("catalog filters provide English names and options", () => {
  const copy = getCatalogFilterCopy("en");
  assert.equal(copy.currency, "Currency");
  assert.equal(copy.availability, "Stock availability");
  assert.equal(copy.allTypes, "All types");
  assert.equal(copy.productTypes.find(item => item.value === "motorcycles")?.label, "Motorcycles");
  assert.equal(copy.priceLowToHigh, "Price: low to high");
  assert.equal(copy.search, "Search");
});

test("catalog filter options preserve the same query values in both locales", () => {
  const idValues = getCatalogFilterCopy("id").productTypes.map(item => item.value);
  const enValues = getCatalogFilterCopy("en").productTypes.map(item => item.value);
  assert.deepEqual(enValues, idValues);
});
