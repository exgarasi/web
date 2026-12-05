import test from "node:test";
import assert from "node:assert/strict";
import { isValidCommissionRate, resolveCommissionRate } from "../src/lib/admin-commission";

test("commission resolution uses seller then category then global priority", () => {
  assert.deepEqual(resolveCommissionRate({ sellerRateBps: 725, categoryRateBps: 900, globalRateBps: 1100 }), { scope: "seller", rateBps: 725 });
  assert.deepEqual(resolveCommissionRate({ sellerRateBps: null, categoryRateBps: 900, globalRateBps: 1100 }), { scope: "category", rateBps: 900 });
  assert.deepEqual(resolveCommissionRate({ sellerRateBps: null, categoryRateBps: null, globalRateBps: 1100 }), { scope: "global", rateBps: 1100 });
  assert.equal(resolveCommissionRate({ sellerRateBps: null, categoryRateBps: null, globalRateBps: null }), null);
});

test("commission rates accept explicit 0–100 percent values only", () => {
  assert.equal(isValidCommissionRate(0), true);
  assert.equal(isValidCommissionRate(10_000), true);
  for (const invalid of [-1, 10_001, 12.5, "500", null]) assert.equal(isValidCommissionRate(invalid), false);
});
