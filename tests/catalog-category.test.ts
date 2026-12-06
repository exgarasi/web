import assert from "node:assert/strict";
import test from "node:test";
import { addLegacyDiecastRoot, normalizeCatalogCategorySlug, resolveActiveCatalogRootSlug, type CatalogBrowserCategory } from "../src/lib/catalog-category";

const actualDiecastHierarchy: CatalogBrowserCategory[] = [
  {
    id: "43ca08e0-36d7-460b-a035-b0f30b0b1f8c",
    parentId: null,
    name: "Diecast",
    slug: "catalog-diecast",
    children: [],
  },
  {
    id: "ee7b94cd-2868-4d85-94f4-77ef04722f9f",
    parentId: null,
    name: "Hobi & Koleksi",
    slug: "hobi-collectible",
    children: [{ id: "1c793519-f6f6-4883-a6f8-6fac657e44ae", name: "Diecast", slug: "diecast" }],
  },
];

test("maps legacy Diecast category links to the current child category slug", () => {
  assert.equal(normalizeCatalogCategorySlug("catalog-diecast"), "diecast");
});

test("legacy Diecast URL selects the top-level compatibility category", () => {
  assert.equal(resolveActiveCatalogRootSlug(actualDiecastHierarchy, "catalog-diecast", "diecast"), "catalog-diecast");
});

test("canonical Diecast URL selects the actual child under Hobi & Koleksi", () => {
  assert.equal(resolveActiveCatalogRootSlug(actualDiecastHierarchy, "diecast", "diecast"), "hobi-collectible");
});

test("an unfiltered catalog route leaves every root and child context unselected", () => {
  const activeRootSlug = resolveActiveCatalogRootSlug(actualDiecastHierarchy, "", "");

  assert.equal(activeRootSlug, "");
  assert.equal(actualDiecastHierarchy.some(category => category.slug === activeRootSlug), false);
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

test("uses the real legacy root ID and child count when the legacy root row exists", () => {
  const result = addLegacyDiecastRoot(
    actualDiecastHierarchy,
    {
      "43ca08e0-36d7-460b-a035-b0f30b0b1f8c": 0,
      "ee7b94cd-2868-4d85-94f4-77ef04722f9f": 3,
      "1c793519-f6f6-4883-a6f8-6fac657e44ae": 3,
    },
  );

  const legacyRoots = result.categories.filter(category => category.slug === "catalog-diecast");
  assert.equal(legacyRoots.length, 1);
  assert.equal(legacyRoots[0]?.id, "43ca08e0-36d7-460b-a035-b0f30b0b1f8c");
  assert.equal(result.listingCounts["43ca08e0-36d7-460b-a035-b0f30b0b1f8c"], 3);
  assert.equal(result.listingCounts["ee7b94cd-2868-4d85-94f4-77ef04722f9f"], 3);
});

