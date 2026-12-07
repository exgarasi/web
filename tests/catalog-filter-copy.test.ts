import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getCatalogFilterCopy } from "../src/lib/catalog-filter-copy";
import { buildCatalogHref, parseCatalogQuery } from "../src/lib/catalog-query";

const filterForm = readFileSync(new URL("../src/app/catalog/catalog-filters.tsx", import.meta.url), "utf8");

test("catalog filters provide Indonesian names and options", () => {
  const copy = getCatalogFilterCopy("id");
  assert.equal(copy.currency, "Mata uang");
  assert.equal(copy.availability, "Ketersediaan stok");
  assert.equal(copy.allTypes, "Semua jenis");
  assert.equal(copy.productTypes.find(item => item.value === "motorcycles")?.label, "Motor");
  assert.equal(copy.priceLowToHigh, "Harga terendah");
  assert.equal(copy.search, "Cari");
});

test("catalog filters provide English names and options", () => {
  const copy = getCatalogFilterCopy("en");
  assert.equal(copy.currency, "Currency");
  assert.equal(copy.availability, "Stock availability");
  assert.equal(copy.allTypes, "All types");
  assert.equal(copy.productTypes.find(item => item.value === "motorcycles")?.label, "Motorcycles");
  assert.equal(copy.priceLowToHigh, "Price: low to high");
  assert.equal(copy.search, "Search");
});

test("catalog filter options preserve the same query values in both locales", () => {
  const idValues = getCatalogFilterCopy("id").productTypes.map(item => item.value);
  const enValues = getCatalogFilterCopy("en").productTypes.map(item => item.value);
  assert.deepEqual(enValues, idValues);
});

test("catalog keeps search and sorting visible and groups secondary filters behind one control", () => {
  const panelStart = filterForm.indexOf("<details className=\"relative");
  const panelEnd = filterForm.indexOf("</details>", panelStart);
  assert.ok(panelStart > 0 && panelEnd > panelStart, "advanced filters must be inside one collapsible panel");
  const primaryControls = filterForm.slice(0, panelStart);
  const filterPanel = filterForm.slice(panelStart, panelEnd);
  assert.match(primaryControls, /MarketplaceSearchInput name="q"/);
  assert.match(primaryControls, /name="sort"/);
  assert.doesNotMatch(primaryControls, /name="(?:currency|type|condition|availability)"/);
  assert.match(filterPanel, /name="currency"/);
  assert.match(filterPanel, /name="type"/);
  assert.match(filterPanel, /name="condition"/);
  assert.match(filterPanel, /name="availability"/);
  assert.match(filterForm, /activeFilterCount/);
  assert.match(filterForm, /clearFiltersHref/);
});

test("catalog filter controls are localized in Indonesian and English", () => {
  assert.equal(getCatalogFilterCopy("id").filters, "Filter");
  assert.equal(getCatalogFilterCopy("en").filters, "Filters");
  assert.equal(getCatalogFilterCopy("id").listingCurrency, "Mata uang listing");
  assert.equal(getCatalogFilterCopy("en").listingCurrency, "Listing currency");
  assert.equal(getCatalogFilterCopy("id").applyFilters, "Terapkan filter");
  assert.equal(getCatalogFilterCopy("en").applyFilters, "Apply filters");
});

test("clearing catalog filters preserves the search and selected category", () => {
  const filters = parseCatalogQuery({
    q: "diecast skyline",
    category: "diecast",
    currency: "IDR",
    type: "diecast",
    condition: "used",
    availability: "in_stock",
    sort: "price_low_high",
  });

  const clearHref = buildCatalogHref({
    ...filters,
    currency: "",
    type: "",
    condition: "",
    availability: "all",
    sort: "newest",
  });

  assert.equal(clearHref, "/catalog?q=diecast+skyline&category=diecast");
});
