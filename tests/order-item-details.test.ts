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
  assert.match(route, /array_agg\(li\.object_key order by li\.sort_order asc, li\.created_at asc\)/);
  assert.match(route, /left join public\.products p on p\.id = oi\.product_id/);
  assert.match(route, /p\.attributes as product_attributes, l\.attributes as listing_attributes/);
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
    image_keys: ["seller/listing/front photo.png", "seller/listing/side.png"],
    category_name: "Diecast",
    brand_name: "Hot Wheels",
    product_attributes: { series: "Boulevard", model: "BMW M3", year: "2024", color: "Blue", details: "Limited edition", ignored_secret: "hidden" },
    listing_attributes: { scale: "1:64" },
  });

  assert.equal(item.title, "Miniature Coupe 1:64");
  assert.equal(item.sku, "SKU-MC-64");
  assert.equal(item.condition, "new");
  assert.equal(item.quantity, 2);
  assert.equal(item.unitPrice, "125000");
  assert.equal(item.lineTotal, "250000");
  assert.equal(item.imageUrl, "https://images.example.test/seller/listing/front%20photo.png");
  assert.deepEqual(item.imageUrls, ["https://images.example.test/seller/listing/front%20photo.png", "https://images.example.test/seller/listing/side.png"]);
  assert.equal(item.brandName, "Hot Wheels");
  assert.equal(item.categoryName, "Diecast");
  assert.deepEqual(item.productDetails.map(({ key }) => key), ["model", "year", "scale", "series", "color", "details"]);
  assert.equal(item.productDetails.some(({ valueId }) => valueId === "hidden"), false);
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
    image_keys: null,
    category_name: null,
    brand_name: null,
    product_attributes: null,
    listing_attributes: null,
  }).imageUrl, null);
  assert.match(view, /Foto dan spesifikasi diambil dari listing saat ini/);
  assert.match(view, /Foto tidak tersedia/);
  assert.match(view, /Rincian pembelian/);
  assert.match(view, /Coba muat lagi/);
  assert.match(view, /Lihat spesifikasi & detail produk/);
  assert.match(view, /item\.imageUrls\.map/);
  assert.match(paymentView, /orderLoadError/);
  assert.match(paymentView, /Coba lagi/);
});

test("order item details expose only supported vehicle fields with localized labels and values", () => {
  const item = mapOrderItemRow({
    id: "item-vehicle",
    sub_order_number: "EX-1003-ABCD",
    store_name: "Dealer",
    product_title_snapshot: "Sedan",
    seller_sku_snapshot: "CAR-01",
    condition_snapshot: "used",
    quantity: 1,
    unit_price_amount: "12000000",
    line_total_amount: "12000000",
    image_key: null,
    image_alt: null,
    image_keys: null,
    category_name: "Mobil",
    brand_name: "Toyota",
    product_attributes: { make: "Toyota", model: "Corolla", mileage_km: 120000, transmission: "automatic", fuel_type: "gasoline", document_status: "complete", negotiable: true, admin_only: { value: "hidden" } },
    listing_attributes: null,
  });
  assert.deepEqual(item.productDetails.map(({ key }) => key), ["make", "model", "mileage_km", "transmission", "fuel_type", "document_status", "negotiable"]);
  assert.equal(item.productDetails.find(({ key }) => key === "transmission")?.valueId, "Otomatis");
  assert.equal(item.productDetails.find(({ key }) => key === "transmission")?.valueEn, "Automatic");
  assert.equal(item.productDetails.find(({ key }) => key === "negotiable")?.valueEn, "Yes");
});

test("ordered item prices retain transaction currency and localize formatting", () => {
  assert.equal(formatOrderItemAmount("125000", "IDR", "id"), new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(125000));
  assert.equal(formatOrderItemAmount("12.5", "USD", "en"), new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(12.5));
  assert.equal(formatOrderItemAmount("invalid", "USD", "en"), "invalid USD");
});
