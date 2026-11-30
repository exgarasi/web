import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const catalogPage = readFileSync(new URL("../src/app/catalog/page.tsx", import.meta.url), "utf8");
const categoryApi = readFileSync(new URL("../src/app/api/admin/categories/route.ts", import.meta.url), "utf8");
const categoryUi = readFileSync(new URL("../src/app/admin/catalog/category-management.tsx", import.meta.url), "utf8");

test("Buyer category groups include legacy Diecast and future Admin-created catalog roots", () => {
  assert.match(catalogPage, /rootSlugs: \["catalog-diecast", "catalog-rc-hobby"\]/);
  assert.match(catalogPage, /public\.category_legacy_mappings/);
  assert.match(catalogPage, /targetMainCategoryId: row\.target_main_category_id/);
  assert.match(catalogPage, /additionalRootSlugs/);
  assert.match(catalogPage, /item\.slug\.startsWith\("catalog-"\)/);
  assert.match(catalogPage, /selected_root\.slug like 'catalog-%'/);
  assert.match(catalogPage, /when 'vehicles' then array\['mobil','motor','sepeda','skuter'\]::text\[\]/);
});

test("Admin can manage catalog roots while legacy vehicle roots remain protected", () => {
  assert.match(categoryApi, /parentId === null && !slug\.startsWith\("catalog-"\)/);
  assert.match(categoryApi, /slug like 'catalog-%'/);
  assert.match(categoryApi, /LEGACY_ROOT_IMMUTABLE/);
  assert.match(categoryApi, /ROOT_IDENTITY_IMMUTABLE/);
  assert.match(categoryApi, /ROOT_HAS_ACTIVE_CHILDREN/);
  assert.match(categoryApi, /status: 409/);
  assert.match(categoryUi, /Edit kategori utama/);
  assert.match(categoryUi, /item\.slug\.startsWith\("catalog-"\)/);
});
