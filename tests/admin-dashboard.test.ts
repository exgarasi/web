import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dashboardNavigationForRoles, orderBarHeight, parseAdminOrderFilters } from "../src/lib/admin-dashboard";

const navigation = [
  { href: "/admin/dashboard", permission: "dashboard.read" },
  { href: "/admin/sales", permission: "finance.read" },
  { href: "/admin/settings", permission: "settings.manage" },
] as const;

test("dashboard navigation only includes modules granted to the current roles", () => {
  assert.deepEqual(dashboardNavigationForRoles(navigation, ["finance"]), [
    navigation[0], navigation[1],
  ]);
  assert.deepEqual(dashboardNavigationForRoles(navigation, ["moderator"]), [navigation[0]]);
  assert.deepEqual(dashboardNavigationForRoles(navigation, ["unknown"]), []);
});

test("order chart bars scale safely for empty, zero, and non-finite values", () => {
  assert.equal(orderBarHeight(0, 0), 0);
  assert.equal(orderBarHeight(2, 0), 0);
  assert.equal(orderBarHeight(Number.NaN, 4), 0);
  assert.equal(orderBarHeight(1, 20), 8);
  assert.equal(orderBarHeight(10, 20), 50);
  assert.equal(orderBarHeight(20, 20), 100);
  assert.equal(orderBarHeight(30, 20), 100);
});

test("finance order monitoring does not join or render buyer identity", () => {
  const orderPage = readFileSync(new URL("../src/app/admin/orders/page.tsx", import.meta.url), "utf8");
  assert.match(orderPage, /left join public\.users u on \$\{canViewOrderDetails\} and u\.id=o\.buyer_user_id/);
  assert.match(orderPage, /canViewOrderDetails \? <p[^>]*>\{String\(order\.buyer_name\)\} · \{String\(order\.buyer_email\)\}<\/p> : null/);
  assert.match(orderPage, /name="q" type="search"/);
  assert.match(orderPage, /u\.full_name ilike \$\{searchPattern\}::text or u\.email ilike \$\{searchPattern\}::text/);
});

test("order filters trim and cap searches and reject duplicate or unknown statuses", () => {
  assert.deepEqual(parseAdminOrderFilters({ q: "  ABC  ", status: "paid" }), { search: "ABC", status: "paid" });
  assert.equal(parseAdminOrderFilters({ q: "x".repeat(100) }).search.length, 80);
  assert.deepEqual(parseAdminOrderFilters({ q: ["first", "second"], status: ["paid"] }), { search: "", status: "" });
  assert.deepEqual(parseAdminOrderFilters({ status: "unrecognized" }), { search: "", status: "" });
});

