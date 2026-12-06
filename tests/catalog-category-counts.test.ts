import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aggregateCategoryListingCounts } from "../src/lib/catalog-category-counts";

const categoryBrowser = readFileSync(new URL("../src/app/catalog/category-browser.tsx", import.meta.url), "utf8");
const catalogPage = readFileSync(new URL("../src/app/catalog/page.tsx", import.meta.url), "utf8");

test("Hobi & Koleksi parent badge rolls up 5 while Diecast child badge shows 3", () => {
  const counts = aggregateCategoryListingCounts(
    [
      { id: "hobby", parentId: null, slug: "hobi-collectible" },
      { id: "diecast", parentId: "hobby", slug: "diecast" },
      { id: "rc", parentId: "hobby", slug: "hobi-rc" },
      { id: "cars", parentId: null, slug: "mobil" },
    ],
    [
      { categoryId: "diecast", count: 3 },
      { categoryId: "rc", count: 2 },
      { categoryId: "cars", count: 4 },
    ],
  );

  assert.deepEqual(counts, { hobby: 5, diecast: 3, rc: 2, cars: 4 });
});

test("actual EXGARASI Diecast child badge is 3 and Hobi root rolls it up", () => {
  const counts = aggregateCategoryListingCounts(
    [
      { id: "hobby-root", parentId: null, slug: "hobi-collectible" },
      { id: "diecast-child", parentId: "hobby-root", slug: "diecast" },
      { id: "rc-child", parentId: "hobby-root", slug: "hobi-rc" },
      { id: "parts-root", parentId: null, slug: "part-aksesori" },
    ],
    [
      { categoryId: "diecast-child", count: 3 },
      { categoryId: "rc-child", count: 0 },
    ],
  );

  assert.equal(counts["diecast-child"], 3);
  assert.equal(counts["hobby-root"], 3);
  assert.equal(counts["rc-child"], 0);
  assert.equal(counts["parts-root"], 0);
});

test("catalog browser binds root and child badges to their respective category IDs", () => {
  assert.match(categoryBrowser, /listingCounts\[item\.id\]\s*\?\?\s*0/);
  assert.match(categoryBrowser, /listingCounts\[child\.id\]\s*\?\?\s*0/);
  assert.match(categoryBrowser, /resolveActiveCatalogRootSlug\(categories, rawCategory, selected\)/);
  assert.match(categoryBrowser, /buildCatalogHref\(filters, \{ category: item\.slug \}\)/);
});

test("catalog page passes the raw category slug separately from normalized query filters", () => {
  assert.match(catalogPage, /const rawCategory = Array\.isArray\(params\.category\)/);
  assert.match(catalogPage, /selected=\{category\} rawCategory=\{rawCategory\}/);
});

test("inactive or unknown categories do not affect visible root counts", () => {
  const counts = aggregateCategoryListingCounts(
    [{ id: "hobby", parentId: null, slug: "hobi-collectible" }],
    [
      { categoryId: "unlisted-category", count: 7 },
      { categoryId: "hobby", count: -1 },
      { categoryId: "hobby", count: Number.NaN },
    ],
  );

  assert.deepEqual(counts, { hobby: 0 });
});

