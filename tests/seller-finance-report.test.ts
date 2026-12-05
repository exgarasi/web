import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync(new URL("../src/app/seller/finance/page.tsx", import.meta.url), "utf8");
const orders = readFileSync(new URL("../src/app/seller/orders/page.tsx", import.meta.url), "utf8");

test("seller sales report requires an active authenticated seller", () => {
  assert.match(page, /getCurrentUser\(\)/);
  assert.match(page, /user\.status !== "active"/);
  assert.match(page, /user\.roles\.includes\("seller"\)/);
});

test("seller sales report scopes sub-orders to owned or managed stores", () => {
  assert.match(page, /s\.owner_user_id=\$\{user\.id\}::uuid/);
  assert.match(page, /sm\.user_id=\$\{user\.id\}::uuid/);
  assert.match(page, /sm\.member_role in \('owner','manager'\)/);
  assert.match(page, /limit 100/);
});

test("completed sales totals use per-sub-order product subtotal only", () => {
  assert.match(page, /so\.subtotal_amount::text/);
  assert.match(page, /String\(row\.status\) === "completed"/);
  assert.match(page, /current\.completedAmount \+= Number\(row\.subtotal_amount\)/);
  assert.match(page, /dihitung dari maksimal 100 sub-order terbaru/);
  assert.match(page, /bukan saldo yang dapat dicairkan/);
  assert.doesNotMatch(page, /ledger_entries|payouts/);
});

test("order workspace links to the seller sales report", () => {
  assert.match(orders, /href="\/seller\/finance"/);
});
