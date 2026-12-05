import test from "node:test";
import assert from "node:assert/strict";
import { buildCatalogHref, parseCatalogQuery } from "../src/lib/catalog-query";

test("catalog query accepts supported filters and trims search input", () => {
  const parsed = parseCatalogQuery({
    q: `  ${"roadster ".repeat(12)}  `,
    category: "mobil-sedan",
    type: "cars",
    condition: "used",
    availability: "in_stock",
    currency: "IDR",
    sort: "price_low_high",
    page: "2",
  });

  assert.equal(parsed.q.length, 80);
  assert.equal(parsed.category, "mobil-sedan");
  assert.equal(parsed.type, "cars");
  assert.equal(parsed.condition, "used");
  assert.equal(parsed.availability, "in_stock");
  assert.equal(parsed.currency, "IDR");
  assert.equal(parsed.sort, "price_low_high");
  assert.equal(parsed.page, 2);
});

test("unsupported filters and unsafe page values fall back to defaults", () => {
  const parsed = parseCatalogQuery({
    type: "vehicle<script>",
    condition: "broken",
    availability: "everything",
    currency: "EUR",
    sort: "random",
    page: "-1",
  });

  assert.equal(parsed.type, "");
  assert.equal(parsed.condition, "");
  assert.equal(parsed.availability, "all");
  assert.equal(parsed.currency, "");
  assert.equal(parsed.sort, "newest");
  assert.equal(parsed.page, 1);
});

test("price sorting requires an explicit currency filter", () => {
  const parsed = parseCatalogQuery({ sort: "price_high_low" });
  assert.equal(parsed.sort, "newest");
});

test("repeated query parameters use the first value safely", () => {
  const parsed = parseCatalogQuery({
    q: ["sedan", "unexpected"],
    currency: ["USD", "EUR"],
    page: ["2", "-1"],
  });

  assert.equal(parsed.q, "sedan");
  assert.equal(parsed.currency, "USD");
  assert.equal(parsed.page, 2);
});

test("catalog pages must be safe positive integers within the page limit", () => {
  assert.equal(parseCatalogQuery({ page: "1.5" }).page, 1);
  assert.equal(parseCatalogQuery({ page: "10001" }).page, 1);
  assert.equal(parseCatalogQuery({ page: "9999" }).page, 9999);
});

test("pagination links preserve filters and omit default query values", () => {
  const filters = parseCatalogQuery({
    q: "GT-R",
    category: "mobil",
    type: "cars",
    condition: "used",
    availability: "all",
    currency: "USD",
    sort: "price_low_high",
  });

  assert.equal(
    buildCatalogHref(filters, { page: 2 }),
    "/catalog?q=GT-R&category=mobil&type=cars&condition=used&currency=USD&sort=price_low_high&page=2",
  );
});

test("category navigation preserves other filters and resets pagination", () => {
  const filters = parseCatalogQuery({ q: "civic", currency: "IDR", page: "3" });
  assert.equal(
    buildCatalogHref(filters, { category: "mobil-sedan" }),
    "/catalog?q=civic&category=mobil-sedan&currency=IDR",
  );
});
