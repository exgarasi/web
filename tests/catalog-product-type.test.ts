import test from "node:test";
import assert from "node:assert/strict";
import { getCatalogProductType } from "../src/lib/catalog-product-type";

test("maps each seeded catalog root to the compatible product_type", () => {
  assert.equal(getCatalogProductType("catalog-diecast"), "diecast");
  assert.equal(getCatalogProductType("catalog-spare-parts"), "parts");
  assert.equal(getCatalogProductType("catalog-aksesori-otomotif"), "accessory");
  assert.equal(getCatalogProductType("catalog-apparel-lifestyle"), "lifestyle");
});

test("maps hobby, other, and future Admin-created roots to other", () => {
  assert.equal(getCatalogProductType("catalog-rc-hobby"), "other");
  assert.equal(getCatalogProductType("catalog-lainnya"), "other");
  assert.equal(getCatalogProductType("catalog-komunitas"), "other");
  assert.equal(getCatalogProductType("legacy-mobil"), "other");
});
