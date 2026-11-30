import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../database/0041_official_store_and_admin_listing.sql", import.meta.url), "utf8");
const route = readFileSync(new URL("../src/app/api/admin/catalog/route.ts", import.meta.url), "utf8");
const form = readFileSync(new URL("../src/app/admin/catalog/admin-product-form.tsx", import.meta.url), "utf8");
const page = readFileSync(new URL("../src/app/admin/catalog/page.tsx", import.meta.url), "utf8");
const imageRoute = readFileSync(new URL("../src/app/api/seller/listings/[listingId]/images/route.ts", import.meta.url), "utf8");

test("official EXGARASI store is seeded idempotently and owned by an active admin", () => {
  assert.match(migration, /'exgarasi-official','EXGARASI Official','official','active'/i);
  assert.match(migration, /u\.status='active' and r\.role in \('super_admin','admin'\)/i);
  assert.match(migration, /on conflict \(slug\) do nothing/i);
  assert.match(migration, /insert into public\.store_members/i);
});

test("official listing creation is restricted to active Admin and Super Admin", () => {
  assert.match(migration, /u\.status='active' and r\.role in \('admin','super_admin'\)/i);
  assert.match(migration, /revoke all on function public\.app_admin_create_official_listing/i);
  assert.match(migration, /grant execute on function public\.app_admin_create_official_listing[\s\S]*to exgarasi_app/i);
});

test("official listing validates SKU range, category, product type, condition, price and stock", () => {
  assert.ok(migration.includes("^EXGM-H[0-9][A-Z]$"));
  assert.match(migration, /category_id/i);
  assert.match(migration, /requested_price<=0/i);
  assert.match(migration, /requested_stock<0/i);
  assert.match(migration, /insert into public\.inventories/i);
  assert.ok(migration.includes("on conflict on constraint inventories_pkey do update"));
});

test("admin product endpoint requires catalog.write and validates SKU", () => {
  assert.match(route, /getAdminAccess\("catalog\.write"\)/);
  assert.match(route, /EXGM-H/);
  assert.match(route, /app_admin_create_official_listing/);
});

test("admin catalog exposes product form only to Admin and Super Admin", () => {
  assert.match(page, /AdminProductForm/);
  assert.match(page, /access\.activeRole === "admin" \|\| access\.activeRole === "super_admin"/);
  assert.match(form, /Pilih 1–5 foto produk/);
  assert.match(form, /pendingListingId/);
});

test("Diecast-only attributes are shown and persisted only for Diecast products", () => {
  assert.match(form, /getCatalogProductType/);
  assert.match(route, /getCatalogProductType/);
  assert.match(page, /slug like 'catalog-%'/);
  assert.match(route, /root\.slug like 'catalog-%'/);
  assert.match(route, /productType === "diecast"[\s\S]*\? \{ scale, series, model_year: modelYear, color, manufacturer_code: manufacturerCode \}[\s\S]*: \{\}/);
});

test("active Admin can upload images to EXGARASI Official draft listings", () => {
  assert.match(imageRoute, /s\.slug = 'exgarasi-official'/);
  assert.match(imageRoute, /s\.store_type = 'official'/);
  assert.match(imageRoute, /r\.role in \('admin', 'super_admin'\)/);
  assert.match(imageRoute, /l\.status = 'draft'/);
});
