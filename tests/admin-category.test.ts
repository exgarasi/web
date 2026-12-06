import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  ADMIN_CATEGORY_BODY_LIMIT,
  parseCategoryCreateInput,
  parseCategoryUpdateInput,
  readBoundedJson,
  toCategorySlug,
} from "../src/lib/admin-category-input";

const route = readFileSync(new URL("../src/app/api/admin/categories/route.ts", import.meta.url), "utf8");
const page = readFileSync(new URL("../src/app/admin/categories/page.tsx", import.meta.url), "utf8");
const categoryUi = readFileSync(new URL("../src/app/admin/categories/category-management.tsx", import.meta.url), "utf8");

test("category slugs are normalized deterministically", () => {
  assert.equal(toCategorySlug("  Aksesori & Koleksi Éksklusif  "), "aksesori-koleksi-eksklusif");
});

test("root categories require the catalog namespace and valid sort order", () => {
  assert.equal(parseCategoryCreateInput({ name: "Suku Cadang", slug: "suku-cadang", parentId: null }).ok, false);
  assert.equal(parseCategoryCreateInput({ name: "Suku Cadang", slug: "catalog-suku-cadang", parentId: null, sortOrder: 2 }).ok, true);
  assert.equal(parseCategoryCreateInput({ name: "Parts", slug: "catalog-parts", parentId: "7c721057-0f6d-49af-bfdb-af2af2632088" }).ok, false);
  assert.equal(parseCategoryCreateInput({ name: "A", slug: "catalog-a", parentId: null }).ok, false);
  assert.equal(parseCategoryCreateInput({ name: "Parts", slug: "catalog-parts", parentId: null, sortOrder: "3" }).ok, false);
  assert.equal(parseCategoryCreateInput({ name: "Parts", slug: "catalog-parts", parentId: null, sortOrder: 10001 }).ok, false);
});

test("subcategory input requires a valid parent UUID and rejects self-parenting", () => {
  const id = "7c721057-0f6d-49af-bfdb-af2af2632088";
  assert.equal(parseCategoryCreateInput({ name: "Mesin", parentId: "bad-id" }).ok, false);
  assert.equal(parseCategoryCreateInput({ name: "Mesin", parentId: id }).ok, true);
  assert.equal(parseCategoryUpdateInput({ id, name: "Parts", slug: "catalog-parts", parentId: id, sortOrder: 1, isActive: true }).ok, false);
});

test("category updates validate status, ID, and immutable slug input shape", () => {
  const valid = {
    id: "7c721057-0f6d-49af-bfdb-af2af2632088",
    name: "Parts",
    slug: "catalog-parts",
    parentId: null,
    sortOrder: 10,
    isActive: false,
  };
  assert.equal(parseCategoryUpdateInput(valid).ok, true);
  assert.equal(parseCategoryUpdateInput({ ...valid, id: "invalid" }).ok, false);
  assert.equal(parseCategoryUpdateInput({ ...valid, isActive: "false" }).ok, false);
});

test("JSON reader rejects declared and streamed oversized request bodies", async () => {
  assert.equal(ADMIN_CATEGORY_BODY_LIMIT, 16 * 1024);

  const declared = new Request("https://admin.example/api/admin/categories", {
    method: "POST",
    headers: { "content-length": "100" },
    body: "{}",
  });
  assert.deepEqual(await readBoundedJson(declared, 8), { ok: false, status: 413, error: "Permintaan terlalu besar." });

  const streamed = new Request("https://admin.example/api/admin/categories", {
    method: "POST",
    body: new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(6));
        controller.enqueue(new Uint8Array(6));
        controller.close();
      },
    }),
    duplex: "half",
  } as RequestInit);
  const result = await readBoundedJson(streamed, 8);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.status, 413);

  const adminLimit = new Request("https://admin.example/api/admin/categories", {
    method: "POST",
    headers: { "content-length": String(ADMIN_CATEGORY_BODY_LIMIT + 1) },
    body: " ".repeat(ADMIN_CATEGORY_BODY_LIMIT + 1),
  });
  assert.deepEqual(await readBoundedJson(adminLimit), { ok: false, status: 413, error: "Permintaan terlalu besar." });
});

test("category write routes use Admin authorization and never delete category data", () => {
  assert.match(route, /getAdminAccess\("catalog\.read"\)/);
  assert.match(route, /getAdminAccess\("catalog\.write"\)/);
  assert.match(route, /canManage\(access\.roles\)/);
  assert.match(route, /withAuthenticatedDb\(async \(tx, userId\)/);
  assert.match(route, /admin\.category\.created/);
  assert.match(route, /admin\.category\.updated/);
  assert.match(route, /returning id, parent_id, name, slug, vertical, sort_order, is_active/);
  assert.match(route, /'name', \$\{before\.name\}::text/);
  assert.match(route, /'sort_order', \$\{before\.sort_order\}::integer/);
  assert.match(route, /'is_active', \$\{after\.is_active\}::boolean/);
  assert.doesNotMatch(route, /delete\s+from\s+public\.categories/i);
  assert.match(route, /Kategori tidak dihapus permanen[\s\S]+status: 405/);
  assert.match(categoryUi, /Referensi produk dan riwayat transaksi tetap memakai ID yang sama/);
  assert.match(page, /AdminCategoryManagement/);
});
