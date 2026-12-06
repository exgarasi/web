import test from "node:test";
import assert from "node:assert/strict";
import { aggregateCategoryListingCounts } from "../src/lib/catalog-category-counts";

test("root category badges show matching listing counts instead of child-category counts", () => {
  const counts = aggregateCategoryListingCounts(
    [
      { id: "hobby", parentId: null },
      { id: "diecast", parentId: "hobby" },
      { id: "rc", parentId: "hobby" },
      { id: "cars", parentId: null },
    ],
    [
      { categoryId: "diecast", count: 3 },
      { categoryId: "rc", count: 2 },
      { categoryId: "cars", count: 4 },
    ],
  );

  assert.deepEqual(counts, { hobby: 5, cars: 4 });
  assert.equal(Object.hasOwn(counts, "diecast"), false);
});

test("direct root listings are included and empty categories show zero", () => {
  const counts = aggregateCategoryListingCounts(
    [
      { id: "diecast", parentId: null },
      { id: "parts", parentId: null },
    ],
    [{ categoryId: "diecast", count: 3 }],
  );

  assert.deepEqual(counts, { diecast: 3, parts: 0 });
});

test("inactive or unknown categories do not affect visible root counts", () => {
  const counts = aggregateCategoryListingCounts(
    [{ id: "hobby", parentId: null }],
    [
      { categoryId: "unlisted-category", count: 7 },
      { categoryId: "hobby", count: -1 },
      { categoryId: "hobby", count: Number.NaN },
    ],
  );

  assert.deepEqual(counts, { hobby: 0 });
});
