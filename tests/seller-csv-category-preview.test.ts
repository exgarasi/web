import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const preview = readFileSync(new URL("../src/app/api/seller/products/bulk/preview/route.ts", import.meta.url), "utf8");
const commit = readFileSync(new URL("../src/app/api/seller/products/bulk/commit/route.ts", import.meta.url), "utf8");

test("CSV preview rejects vehicle-only categories and ambiguous category names", () => {
  assert.match(preview, /select name, slug from public\.categories/);
  assert.match(preview, /vehicleCategorySlugs/);
  assert.match(preview, /matches\.length > 1/);
  assert.match(preview, /Kategori kendaraan harus dibuat melalui alur listing kendaraan/);
});

test("CSV commit returns clear mapping and image preservation errors", () => {
  assert.match(commit, /VEHICLE_CATEGORY_NOT_SUPPORTED/);
  assert.match(commit, /CATEGORY_AMBIGUOUS/);
  assert.match(commit, /IMAGE_PRESERVATION_UNSUPPORTED/);
});

test("CSV commit authorizes an active store before fetching external images", () => {
  const authorization = commit.indexOf("await withAuthenticatedDb(async (tx, appUserId)");
  const imageFetch = commit.indexOf("imageKeys = await uploadImages");
  assert.ok(authorization >= 0 && imageFetch > authorization);
  assert.match(commit, /store\.status !== "active"/);
  assert.match(commit, /\["owner", "manager", "catalog"\]/);
});
