import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  isAllowedSellerFulfillmentTransition,
  parseSellerFulfillmentInput,
} from "../src/lib/seller-fulfillment";

const id = "b4c6a1d2-3e4f-4a5b-8c6d-7e8f90123456";
const orderPage = readFileSync(new URL("../src/app/seller/orders/page.tsx", import.meta.url), "utf8");
const fulfillmentUi = readFileSync(new URL("../src/app/seller/orders/seller-fulfillment.tsx", import.meta.url), "utf8");

test("accepts valid processing and ready-to-ship requests", () => {
  assert.equal(parseSellerFulfillmentInput({ subOrderId: id, nextStatus: "processing" }).ok, true);
  assert.equal(parseSellerFulfillmentInput({ subOrderId: id, nextStatus: "ready_to_ship" }).ok, true);
});

test("requires a courier, tracking number and event description when shipping", () => {
  assert.equal(parseSellerFulfillmentInput({ subOrderId: id, nextStatus: "shipped" }).ok, false);
  assert.equal(parseSellerFulfillmentInput({
    subOrderId: id,
    nextStatus: "shipped",
    courierCode: "jne",
    trackingNumber: "JNE123456789",
    eventDescription: "Paket diserahkan ke kurir",
  }).ok, true);
});

test("rejects malformed identifiers, unsupported states and unsafe tracking input", () => {
  assert.equal(parseSellerFulfillmentInput({ subOrderId: "not-a-uuid", nextStatus: "processing" }).ok, false);
  assert.equal(parseSellerFulfillmentInput({ subOrderId: id, nextStatus: "cancelled" }).ok, false);
  assert.equal(parseSellerFulfillmentInput({
    subOrderId: id,
    nextStatus: "shipped",
    courierCode: "jne",
    trackingNumber: "abc",
    eventDescription: "Paket dikirim",
  }).ok, false);
});

test("enforces the one-way seller fulfillment state machine", () => {
  assert.equal(isAllowedSellerFulfillmentTransition("awaiting_fulfillment", "processing"), true);
  assert.equal(isAllowedSellerFulfillmentTransition("processing", "ready_to_ship"), true);
  assert.equal(isAllowedSellerFulfillmentTransition("ready_to_ship", "shipped"), true);
  assert.equal(isAllowedSellerFulfillmentTransition("awaiting_fulfillment", "shipped"), false);
  assert.equal(isAllowedSellerFulfillmentTransition("shipped", "processing"), false);
  assert.equal(isAllowedSellerFulfillmentTransition("shipped", "shipped"), false);
  assert.equal(isAllowedSellerFulfillmentTransition("cancelled", "processing"), false);
});

test("seller order workspace reads and displays persisted tracking events", () => {
  assert.match(orderPage, /from public\.tracking_events te where te\.shipment_id=sh\.id/);
  assert.match(orderPage, /trackingEvents: Array\.isArray\(row\.tracking_events\)/);
  assert.match(fulfillmentUi, /order\.trackingEvents\.map/);
  assert.match(fulfillmentUi, /event\.description/);
});

test("seller order items show purchase snapshots and the listing image with a clear fallback", () => {
  assert.match(orderPage, /oi\.condition_snapshot::text/);
  assert.match(orderPage, /oi\.unit_price_amount/);
  assert.match(orderPage, /oi\.line_total_amount/);
  assert.match(orderPage, /from public\.listing_images li/);
  assert.match(orderPage, /where li\.listing_id = oi\.listing_id/);
  assert.match(orderPage, /resolvePublicImageUrl\(item\.imageKey/);
  assert.match(fulfillmentUi, /Barang yang dipesan/);
  assert.match(fulfillmentUi, /Foto dari listing saat ini/);
  assert.match(fulfillmentUi, /Foto tidak tersedia/);
  assert.match(fulfillmentUi, /item\.lineTotalAmount/);
});

test("seller order queue filters authorized sub-orders and paginates newest-first", () => {
  assert.match(orderPage, /parseSellerOrderStatus\(params\.status\)/);
  assert.match(orderPage, /so\.status::text = \$\{status\}/);
  assert.match(orderPage, /sm\.member_role in \('owner','manager','fulfillment'\)/);
  assert.match(orderPage, /limit \$\{ORDER_HISTORY_PAGE_SIZE \+ 1\}/);
  assert.match(orderPage, /offset \$\{\(page - 1\) \* ORDER_HISTORY_PAGE_SIZE\}/);
  assert.match(orderPage, /Navigasi halaman pesanan/);
});



