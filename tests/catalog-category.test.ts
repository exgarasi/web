import assert from "node:assert/strict";
import test from "node:test";
import { normalizeCatalogCategorySlug } from "../src/lib/catalog-category";

test("maps legacy Diecast category links to the current child category slug", () => {
  assert.equal(normalizeCatalogCategorySlug("catalog-diecast"), "diecast");
});

test("normalizes slug casing and whitespace while retaining safe unknown slugs", () => {
  assert.equal(normalizeCatalogCategorySlug("  HOBI-COLLECTIBLE  "), "hobi-collectible");
  assert.equal(normalizeCatalogCategorySlug("__proto__"), "__proto__");
});
