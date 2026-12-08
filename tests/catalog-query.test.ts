import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildCatalogHref, parseCatalogQuery } from "../src/lib/catalog-query";

const catalogPage = readFileSync(new URL("../src/app/catalog/page.tsx", import.meta.url), "utf8");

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

test("legacy catalog-diecast links resolve to the current Diecast child slug", () => {
  const parsed = parseCatalogQuery({ category: "catalog-diecast" });
  assert.equal(parsed.category, "diecast");
  assert.equal(buildCatalogHref(parsed), "/catalog?category=diecast");
});

test("base and empty-category catalog URLs stay unfiltered and the all-categories link clears the filter", () => {
  assert.equal(parseCatalogQuery({}).category, "");
  assert.equal(parseCatalogQuery({ category: "" }).category, "");

  const diecastFilters = parseCatalogQuery({ category: "diecast" });
  assert.equal(buildCatalogHref(diecastFilters, { category: "" }), "/catalog");
});

test("unknown category parameters remain plain strings and cannot resolve object prototypes", () => {
  assert.equal(parseCatalogQuery({ category: "__proto__" }).category, "__proto__");
});

test("Diecast child slug query matches products assigned to that child category", () => {
  assert.match(catalogPage, /c\.slug\s*=\s*\$\{category\}\s+or\s+c\.parent_id\s*=\s*\(select id from public\.categories where slug = \$\{category\}/);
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
test("disabled price sorting explains its listing-currency requirement in Indonesian and English", () => {
  const copy = readFileSync(new URL("../src/lib/catalog-filter-copy.ts", import.meta.url), "utf8");
  const filters = readFileSync(new URL("../src/app/catalog/catalog-filters.tsx", import.meta.url), "utf8");

  assert.match(copy, /chooseListingCurrency: id \? "pilih mata uang listing" : "choose a listing currency"/);
  assert.equal(filters.match(/disabled=\{!filters\.currency\}/g)?.length, 2);
  assert.equal(filters.match(/copy\.chooseListingCurrency/g)?.length, 2);
});

