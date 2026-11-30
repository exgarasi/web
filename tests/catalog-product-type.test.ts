import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getCatalogProductType } from "../src/lib/catalog-product-type";

const migration = readFileSync(new URL("../database/0049_seller_bulk_product_type_mapping.sql", import.meta.url), "utf8");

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
});

test("CSV migration derives product type from mapped catalog roots and rejects vehicle categories", () => {
  assert.match(migration, /public\.category_legacy_mappings/);
  assert.match(migration, /CATEGORY_MAPPING_TABLE_MISSING/);
  assert.match(migration, /root\.slug LIKE 'catalog-%'/);
  assert.match(migration, /legacy_vehicle/);
  assert.match(migration, /VEHICLE_CATEGORY_NOT_SUPPORTED/);
  assert.match(migration, /product_type = v_product_type/);
  assert.match(migration, /v_root_slug NOT LIKE 'catalog-%'/);
  assert.match(migration, /CATEGORY_AMBIGUOUS/);
  assert.match(migration, /SET search_path = ''/);
});
