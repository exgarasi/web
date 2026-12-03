import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const preview = readFileSync(new URL("../src/app/api/seller/products/bulk/preview/route.ts", import.meta.url), "utf8");
const migration = readFileSync(new URL("../database/0049_seller_bulk_product_type_mapping.sql", import.meta.url), "utf8");

test("Seller CSV accepts seller-defined SKU formats without an EXGM/H0A-H9Z pattern", () => {
  assert.match(preview, /data\.sku\.length > 100/);
  assert.match(migration, /length\(trim\(coalesce\(p_payload->>'sku',''\)\)\) NOT BETWEEN 1 AND 100/);
  assert.doesNotMatch(preview, /EXGM-H|H\[0-9\]\[A-Z\]/);
  assert.doesNotMatch(migration, /EXGM-H|H\[0-9\]\[A-Z\]/);
});

test("Seller SKU uniqueness is scoped to the seller store and case-insensitive", () => {
  assert.match(preview, /select id, seller_sku from public\.listings where store_id=\$\{storeId\}::uuid/);
  assert.match(preview, /d\.sku\.toLowerCase\(\)/);
  assert.match(migration, /l\.store_id = p_store_id[\s\S]*lower\(l\.seller_sku\) = lower\(trim\(p_payload->>'sku'\)\)/);
});
