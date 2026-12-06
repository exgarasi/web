import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { formatOrderItemAmount, isOrderId, mapOrderItemRow } from "../src/lib/order-item-details";

const route = readFileSync(new URL("../src/app/api/orders/[orderId]/items/route.ts", import.meta.url), "utf8");
const view = readFileSync(new URL("../src/app/orders/[orderId]/order-items-view.tsx", import.meta.url), "utf8");
const paymentView = readFileSync(new URL("../src/app/orders/[orderId]/order-payment-view.tsx", import.meta.url), "utf8");

test("order item endpoint only returns rows after confirming buyer ownership", () => {
  assert.match(route, /where id = \$\{orderId\}::uuid and buyer_user_id = \$\{buyerUserId\}::uuid/);
  assert.match(route, /where so\.order_id = \$\{orderId\}::uuid/);
  assert.match(route, /Cache-Control.*private, no-store/);
  assert.doesNotMatch(route, /\b(insert|update|delete)\s+into?\s+public\./i);
});

test("order item endpoint rejects malformed ids", () => {
  assert.equal(isOrderId("9ee361b9-d82e-4211-8543-f279dba5bfb6"), true);
  assert.equal(isOrderId("../orders"), false);
  assert.equal(isOrderId("00000000-0000-0000-0000-000000000000"), false);
});

test("ordered item view preserves purchase snapshots and safely degrades missing images", () => {
  process.env.R2_PUBLIC_BASE_URL = "https://images.example.test/";
  const item = mapOrderItemRow({
    id: "item-1",
    sub_order_number: "EX-1001-ABCD",
    store_name: "Toko Diecast",
    product_title_snapshot: "Miniature Coupe 1:64",
    seller_sku_snapshot: "SKU-MC-64",
    condition_snapshot: "new",
    quantity: 2,
    unit_price_amount: "125000",
    line_total_amount: "250000",
    image_key: "seller/listing/front photo.png",
    image_alt: "Miniature coupe from front",
  });

  assert.equal(item.title, "Miniature Coupe 1:64");
  assert.equal(item.sku, "SKU-MC-64");
  assert.equal(item.condition, "new");
  assert.equal(item.quantity, 2);
  assert.equal(item.unitPrice, "125000");
  assert.equal(item.lineTotal, "250000");
  assert.equal(item.imageUrl, "https://images.example.test/seller/listing/front%20photo.png");
  assert.equal(mapOrderItemRow({
    id: "item-2",
    sub_order_number: "EX-1002-EFGH",
    store_name: "Toko Diecast",
    product_title_snapshot: "Miniature Coupe 1:64",
    seller_sku_snapshot: "SKU-MC-64",
    condition_snapshot: "used",
    quantity: 1,
    unit_price_amount: "100000",
    line_total_amount: "100000",
    image_key: null,
    image_alt: null,
  }).imageUrl, null);
  assert.match(view, /Foto diambil dari listing yang tersedia saat ini/);
  assert.match(view, /Foto tidak tersedia/);
  assert.match(view, /Rincian pembelian/);
  assert.match(view, /Coba muat lagi/);
  assert.match(paymentView, /orderLoadError/);
  assert.match(paymentView, /Coba lagi/);
});

test("ordered item prices retain transaction currency and localize formatting", () => {
  assert.equal(formatOrderItemAmount("125000", "IDR", "id"), new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(125000));
  assert.equal(formatOrderItemAmount("12.5", "USD", "en"), new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(12.5));
  assert.equal(formatOrderItemAmount("invalid", "USD", "en"), "invalid USD");
});
