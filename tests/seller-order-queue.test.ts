import test from "node:test";
import assert from "node:assert/strict";
import {
  getNextSellerFulfillmentStatus,
  getSellerOrderStatusLabel,
  parseSellerOrderStatus,
  SELLER_ORDER_STATUSES,
} from "../src/lib/seller-order-queue";

test("seller order queue accepts only supported sub-order statuses", () => {
  for (const status of SELLER_ORDER_STATUSES) assert.equal(parseSellerOrderStatus(status), status);
  assert.equal(parseSellerOrderStatus(undefined), "");
  assert.equal(parseSellerOrderStatus("paid"), "");
  assert.equal(parseSellerOrderStatus("processing&status=cancelled"), "");
  assert.equal(parseSellerOrderStatus(["shipped", "cancelled"]), "shipped");
});

test("unpaid seller orders have a clear label and no fulfillment action", () => {
  assert.equal(parseSellerOrderStatus("pending_payment"), "pending_payment");
  assert.equal(getSellerOrderStatusLabel("pending_payment"), "Menunggu pembayaran");
  assert.equal(getNextSellerFulfillmentStatus("pending_payment"), null);
});

test("paid fulfillment statuses retain the existing one-way seller actions", () => {
  assert.equal(getNextSellerFulfillmentStatus("awaiting_fulfillment"), "processing");
  assert.equal(getNextSellerFulfillmentStatus("processing"), "ready_to_ship");
  assert.equal(getNextSellerFulfillmentStatus("ready_to_ship"), "shipped");
  assert.equal(getNextSellerFulfillmentStatus("shipped"), null);
});


