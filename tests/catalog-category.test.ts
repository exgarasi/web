import assert from "node:assert/strict";
import test from "node:test";
import { addLegacyDiecastRoot, normalizeCatalogCategorySlug } from "../src/lib/catalog-category";

test("maps legacy Diecast category links to the current child category slug", () => {
  assert.equal(normalizeCatalogCategorySlug("catalog-diecast"), "diecast");
});

test("normalizes slug casing and whitespace while retaining safe unknown slugs", () => {
  assert.equal(normalizeCatalogCategorySlug("  HOBI-COLLECTIBLE  "), "hobi-collectible");
  assert.equal(normalizeCatalogCategorySlug("__proto__"), "__proto__");
});

test("adds a top-level Diecast alias with child count 3 and preserves Hobi parent count 5", () => {
  const result = addLegacyDiecastRoot(
    [{
      id: "hobby-root",
      parentId: null,
      name: "Hobi & Koleksi",
      slug: "hobi-collectible",
      children: [{ id: "diecast-child", name: "Diecast", slug: "diecast" }],
    }],
    { "hobby-root": 5, "diecast-child": 3 },
  );

  const syntheticRoot = result.categories.find(category => category.slug === "catalog-diecast");
  assert.equal(syntheticRoot?.name, "Diecast");
  assert.equal(result.listingCounts[syntheticRoot?.id ?? ""], 3);
  assert.equal(result.listingCounts["hobby-root"], 5);
});
