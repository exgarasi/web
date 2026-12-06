import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dashboard = readFileSync(new URL("../src/app/seller/dashboard/page.tsx", import.meta.url), "utf8");

test("seller dashboard uses authenticated database reads scoped to store ownership and membership", () => {
  assert.match(dashboard, /withAuthenticatedDb\(async \(tx\)/);
  assert.match(dashboard, /s\.owner_user_id=\$\{user\.id\}::uuid or sm\.member_role in \('owner','manager','catalog','fulfillment'\)/);
  assert.match(dashboard, /sm\.member_role in \('owner','manager','fulfillment'\)/);
  assert.match(dashboard, /sm\.member_role in \('owner','manager','finance'\)/);
  assert.doesNotMatch(dashboard, /mock|fixture/i);
});

test("seller dashboard summarizes actionable orders, moderation, and stock states", () => {
  assert.match(dashboard, /awaiting_fulfillment/);
  assert.match(dashboard, /ready_to_ship/);
  assert.match(dashboard, /pending_review/);
  assert.match(dashboard, /out_of_stock/);
  assert.match(dashboard, /low_stock/);
  assert.match(dashboard, /Pesanan terbaru/);
  assert.match(dashboard, /Produk & moderasi/);
});

test("dashboard exposes safe stock adjustment and describes payout limitations accurately", () => {
  assert.match(dashboard, /SellerInventoryAdjustments/);
  assert.match(dashboard, /Saldo tersedia dan permintaan payout belum disediakan backend/);
  assert.match(dashboard, /bukan saldo yang bisa dicairkan/);
});
