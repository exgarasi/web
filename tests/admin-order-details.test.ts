import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { canReadAdminOrderDetails } from "../src/lib/admin-order-access";

const page = readFileSync(new URL("../src/app/admin/orders/[orderId]/page.tsx", import.meta.url), "utf8");

test("platform order detail is restricted to Admin and Super Admin", () => {
  assert.equal(canReadAdminOrderDetails(["admin"]), true);
  assert.equal(canReadAdminOrderDetails(["super_admin"]), true);
  assert.equal(canReadAdminOrderDetails(["finance"]), false);
  assert.equal(canReadAdminOrderDetails(["moderator"]), false);
  assert.equal(canReadAdminOrderDetails(["buyer", "seller"]), false);
});

test("order details use immutable order item snapshots and perform no writes", () => {
  assert.match(page, /getAdminAccess\("orders\.read"\)/);
  assert.match(page, /canReadAdminOrderDetails\(access\.roles\)/);
  assert.match(page, /seller_sku_snapshot/);
  assert.match(page, /product_title_snapshot/);
  assert.match(page, /unit_price_amount/);
  assert.match(page, /from public\.payments/);
  assert.doesNotMatch(page, /\b(insert|update|delete)\s+into?\s+public\./i);
});
