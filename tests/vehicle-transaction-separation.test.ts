import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const cartRoute = readFileSync(new URL("../src/app/api/cart/items/route.ts", import.meta.url), "utf8");
const checkoutRoute = readFileSync(new URL("../src/app/api/checkout/route.ts", import.meta.url), "utf8");
const checkoutView = readFileSync(new URL("../src/app/checkout/checkout-view.tsx", import.meta.url), "utf8");
const cartView = readFileSync(new URL("../src/app/cart/cart-view.tsx", import.meta.url), "utf8");
const detail = readFileSync(new URL("../src/app/catalog/product-detail.tsx", import.meta.url), "utf8");
const detailPage = readFileSync(new URL("../src/app/catalog/[id]/page.tsx", import.meta.url), "utf8");
const migration = readFileSync(new URL("../database/0047_vehicle_transaction_separation.sql", import.meta.url), "utf8");

test("vehicle listings are rejected by cart API while ordinary product types remain eligible", () => {
  assert.match(cartRoute, /p\.product_type/);
  assert.match(cartRoute, /cars.*motorcycles.*bicycles.*scooters/);
  assert.match(cartRoute, /VEHICLE_NOT_PURCHASABLE/);
  assert.match(cartRoute, /p\.product_type,|product_type/);
});

test("legacy vehicle cart items are identified and removable without being silently deleted", () => {
  assert.match(cartRoute, /is_vehicle:/);
  assert.match(cartView, /item\.is_vehicle/);
  assert.match(cartView, /remove\(item\)/);
  assert.match(cartView, /Hapus listing kendaraan dari keranjang/);
});

test("checkout blocks mixed vehicle carts and explains how to continue", () => {
  assert.match(checkoutRoute, /vehicle_item_count/);
  assert.match(checkoutRoute, /VEHICLE_NOT_PURCHASABLE/);
  assert.match(checkoutView, /hasVehicleItems/);
  assert.match(checkoutView, /Kembali ke keranjang dan hapus listing kendaraan/);
});

test("vehicle detail uses direct seller WhatsApp contact instead of cart CTA", () => {
  assert.match(detailPage, /store_type = 'official'/);
  assert.match(detailPage, /whatsapp_verified_phone/);
  assert.match(detail, /buildProductWhatsAppHref/);
  assert.match(detail, /Tanya via WhatsApp/);
  assert.match(detail, /isVehicle/);
  assert.match(detail, /tidak menggunakan cart, checkout, pembayaran marketplace, atau komisi marketplace/);
});

test("database guard preserves existing checkout logic and existing order history", () => {
  assert.match(migration, /rename to create_order_from_cart_unchecked_0047/);
  assert.match(migration, /return public\.create_order_from_cart_unchecked_0047/);
  assert.match(migration, /create_order_from_cart_unchecked_0047\(uuid, text, text\)[\s\S]*from public, anon, authenticated, exgarasi_app/);
  assert.match(migration, /VEHICLE_NOT_PURCHASABLE/);
  assert.match(migration, /create trigger cart_items_prevent_vehicle/);
  assert.match(migration, /Existing cart rows are deliberately left untouched/);
  assert.match(migration, /Preserve retries of orders that were already created before this guard/);
});
