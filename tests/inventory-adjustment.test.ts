import test from "node:test";
import assert from "node:assert/strict";
import { parseInventoryAdjustmentInput } from "../src/lib/inventory-adjustment";

const listingId = "b4c6a1d2-3e4f-4a5b-8c6d-7e8f90123456";

test("accepts positive and negative integer stock adjustments with an audit note", () => {
  assert.deepEqual(parseInventoryAdjustmentInput({ listingId, quantityDelta: 5, note: "Stock received" }), {
    ok: true, value: { listingId, quantityDelta: 5, note: "Stock received" },
  });
  assert.equal(parseInventoryAdjustmentInput({ listingId, quantityDelta: -2, note: "Damaged item" }).ok, true);
});

test("rejects zero, decimals, unsafe integers and excessive adjustment quantities", () => {
  for (const quantityDelta of [0, 1.5, Number.MAX_SAFE_INTEGER + 1, 100001, -100001]) {
    assert.equal(parseInventoryAdjustmentInput({ listingId, quantityDelta, note: "Stock count" }).ok, false);
  }
});

test("rejects invalid listing IDs and missing or invalid audit notes", () => {
  assert.equal(parseInventoryAdjustmentInput({ listingId: "bad-id", quantityDelta: 1, note: "Reason" }).ok, false);
  assert.equal(parseInventoryAdjustmentInput({ listingId, quantityDelta: 1, note: "no" }).ok, false);
  assert.equal(parseInventoryAdjustmentInput({ listingId, quantityDelta: 1, note: "x".repeat(501) }).ok, false);
  assert.equal(parseInventoryAdjustmentInput(null).ok, false);
});
