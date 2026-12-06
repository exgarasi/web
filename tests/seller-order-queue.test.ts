import test from "node:test";
import assert from "node:assert/strict";
import { parseSellerOrderStatus, SELLER_ORDER_STATUSES } from "../src/lib/seller-order-queue";

test("seller order queue accepts only supported sub-order statuses", () => {
  for (const status of SELLER_ORDER_STATUSES) assert.equal(parseSellerOrderStatus(status), status);
  assert.equal(parseSellerOrderStatus(undefined), "");
  assert.equal(parseSellerOrderStatus("paid"), "");
  assert.equal(parseSellerOrderStatus("processing&status=cancelled"), "");
  assert.equal(parseSellerOrderStatus(["shipped", "cancelled"]), "shipped");
});

