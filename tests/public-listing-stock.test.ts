import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../database/0050_public_listing_stock_read.sql", import.meta.url), "utf8");
const detailPage = readFileSync(new URL("../src/app/catalog/[id]/page.tsx", import.meta.url), "utf8");
const catalogPage = readFileSync(new URL("../src/app/catalog/page.tsx", import.meta.url), "utf8");
const cartRoute = readFileSync(new URL("../src/app/api/cart/items/route.ts", import.meta.url), "utf8");

test("public stock function is security definer and limits output to approved active listings", () => {
  assert.ok(migration.includes("security definer"));
  assert.ok(migration.includes("set row_security = off"));
  assert.ok(migration.includes("l.status = 'active'"));
  assert.ok(migration.includes("s.status = 'active'"));
  assert.ok(migration.includes("p.moderation_status = 'approved'"));
  assert.ok(migration.includes("revoke all"));
  assert.ok(migration.includes("grant execute"));
});

test("product, catalog, and cart surfaces use the RLS-safe stock function", () => {
  assert.ok(detailPage.includes("app_public_listing_available_stock(l.id)"));
  assert.ok(catalogPage.includes("app_public_listing_available_stock(l.id)"));
  assert.equal((cartRoute.match(/app_public_listing_available_stock\(l\.id\)/g) ?? []).length, 3);
});
