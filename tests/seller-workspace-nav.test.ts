import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const root = new URL("../src/app/seller/", import.meta.url);
const nav = readFileSync(new URL("../src/app/seller/seller-workspace-nav.tsx", import.meta.url), "utf8");
const dashboard = readFileSync(new URL("../src/app/seller/dashboard/page.tsx", import.meta.url), "utf8");

test("Seller workspace navigation points to existing Seller pages and marks the current section", () => {
  const destinations = [
    ["dashboard", "dashboard/page.tsx"],
    ["products", "listings/page.tsx"],
    ["orders", "orders/page.tsx"],
    ["finance", "finance/page.tsx"],
  ] as const;

  for (const [section, page] of destinations) {
    assert.match(nav, new RegExp(`id: "${section}"`));
    assert.ok(existsSync(new URL(page, root)), `Missing Seller page for ${section}`);
  }
  assert.match(nav, /aria-current=\{isActive \? "page" : undefined\}/);
});

test("dashboard quick actions target existing Seller flows and real dashboard sections", () => {
  for (const href of ["/seller/catalog-products/new", "/seller/listings/new"]) assert.match(dashboard, new RegExp(href.replaceAll("/", "\\/")));
  for (const id of ["seller-bulk-import", "seller-store-profile", "seller-verification"]) {
    assert.match(dashboard, new RegExp(`id="${id}"`));
    assert.match(dashboard, new RegExp(`href="#${id}"`));
  }
  assert.match(dashboard, /withAuthenticatedDb/);
  assert.doesNotMatch(dashboard, /mock|fixture/i);
});

test("Seller operational pages include the shared workspace navigation", () => {
  for (const path of [
    "../src/app/seller/dashboard/page.tsx",
    "../src/app/seller/listings/page.tsx",
    "../src/app/seller/orders/page.tsx",
    "../src/app/seller/finance/page.tsx",
    "../src/app/seller/catalog-products/new/page.tsx",
    "../src/app/seller/listings/new/page.tsx",
  ]) assert.match(readFileSync(new URL(path, import.meta.url), "utf8"), /SellerWorkspaceNav/);
});
