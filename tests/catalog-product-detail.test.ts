import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readBoundedJsonBody } from "../src/lib/bounded-json";

const detail = readFileSync(new URL("../src/app/catalog/product-detail.tsx", import.meta.url), "utf8");
const cartRoute = readFileSync(new URL("../src/app/api/cart/items/route.ts", import.meta.url), "utf8");

test("product gallery supports selecting, navigating, and enlarging public listing photos", () => {
  assert.match(detail, /aria-label=.*Perbesar foto/);
  assert.match(detail, /<dialog ref=\{galleryDialogRef\}/);
  assert.match(detail, /dialog\.showModal\(\)/);
  assert.match(detail, /closeGalleryButtonRef\.current\?\.focus\(\)/);
  assert.match(detail, /previousFocus\.focus\(\)/);
  assert.match(detail, /Foto sebelumnya/);
  assert.match(detail, /Foto berikutnya/);
  assert.match(detail, /onCancel=\{\(event\) => \{ event\.preventDefault\(\); setGalleryOpen\(false\); \}\}/);
  assert.match(detail, /event\.key === "ArrowLeft"/);
  assert.match(detail, /event\.key === "ArrowRight"/);
});

test("catalog Buy now reuses the authenticated cart and existing checkout flow", () => {
  assert.match(detail, /fetch\("\/api\/cart\/items"/);
  assert.match(detail, /intent: "buy_now"/);
  assert.match(detail, /id \? "Beli sekarang" : "Buy now"/);
  assert.match(detail, /router\.push\("\/checkout"\)/);
  assert.match(detail, /isVehicle \?/);
});

test("vehicle listings are WhatsApp-only and rejected by the cart API before cart access", () => {
  const catalogQuery = readFileSync(new URL("../src/lib/catalog-query.ts", import.meta.url), "utf8");
  assert.match(catalogQuery, /export function isVehicleProductType/);
  assert.match(catalogQuery, /\["cars", "motorcycles", "bicycles", "scooters"\]/);
  assert.match(detail, /isVehicleProductType\(product\.productType\)/);
  assert.match(cartRoute, /select l\.id, p\.product_type::text as product_type/);
  const vehicleGuard = cartRoute.indexOf("if (isVehicleProductType(String(listings[0].product_type ?? \"\")))");
  const cartRead = cartRoute.indexOf("select id from public.carts");
  assert.ok(vehicleGuard >= 0 && vehicleGuard < cartRead, "vehicle guard must run before any active cart read or mutation");
  assert.match(cartRoute, /VEHICLE_NOT_PURCHASABLE/);
});

test("legacy vehicle cart items are identified and blocked from checkout with recovery guidance", () => {
  const cartView = readFileSync(new URL("../src/app/cart/cart-view.tsx", import.meta.url), "utf8");
  const checkoutRoute = readFileSync(new URL("../src/app/api/checkout/route.ts", import.meta.url), "utf8");
  const checkoutView = readFileSync(new URL("../src/app/checkout/checkout-view.tsx", import.meta.url), "utf8");
  assert.match(cartRoute, /select ci\.id as item_id, ci\.quantity, l\.id as listing_id, p\.product_type::text as product_type/);
  assert.match(cartView, /items\.some\(\(item\) => isVehicleProductType\(item\.product_type\)\)/);
  assert.match(cartView, /Hapus kendaraan untuk checkout/);
  assert.match(cartView, /Detail kendaraan/);
  assert.match(checkoutRoute, /vehicle_item_count/);
  assert.match(checkoutView, /data\.cart\.vehicle_item_count > 0/);
  assert.match(checkoutView, /Kendaraan tidak dapat dibeli melalui checkout/);
});

test("Buy now refuses to mix itself into a non-empty active cart", () => {
  assert.match(cartRoute, /intent === "buy_now"/);
  assert.match(cartRoute, /CART_NOT_EMPTY/);
  assert.match(cartRoute, /where c\.user_id=\$\{appUserId\}::uuid and c\.status='active'/);
  assert.match(detail, /Your cart already has items/);
});

test("cart write requests use bounded streaming JSON and serialize per-user cart creation", () => {
  assert.match(cartRoute, /readBoundedJsonBody\(request, 8 \* 1024\)/);
  const lockIndex = cartRoute.indexOf("pg_advisory_xact_lock");
  const cartReadIndex = cartRoute.indexOf("select id from public.carts");
  assert.ok(lockIndex >= 0 && cartReadIndex > lockIndex, "the transaction lock must precede the active cart read");
  assert.match(cartRoute, /CART_NOT_EMPTY/);
});

test("bounded JSON parser accepts valid bodies and rejects malformed or oversized requests", async () => {
  const valid = new Request("https://example.test/cart", { method: "POST", body: JSON.stringify({ listingId: "listing" }) });
  assert.deepEqual(await readBoundedJsonBody(valid, 128), { ok: true, value: { listingId: "listing" } });

  const malformed = new Request("https://example.test/cart", { method: "POST", body: "{" });
  assert.deepEqual(await readBoundedJsonBody(malformed, 128), { ok: false, status: 400 });

  const oversized = new Request("https://example.test/cart", { method: "POST", headers: { "Content-Length": "129" }, body: " ".repeat(129) });
  assert.deepEqual(await readBoundedJsonBody(oversized, 128), { ok: false, status: 413 });

  const streamed = new Request("https://example.test/cart", {
    method: "POST",
    body: new ReadableStream({
      start(controller) { controller.enqueue(new Uint8Array(80)); controller.enqueue(new Uint8Array(60)); controller.close(); },
    }),
    duplex: "half",
  } as RequestInit & { duplex: "half" });
  assert.deepEqual(await readBoundedJsonBody(streamed, 128), { ok: false, status: 413 });
});

test("catalog purchase quantity is capped to both available stock and the cart API limit", () => {
  assert.match(detail, /const maxQuantity = getCartItemQuantityLimit\(product\.stock\)/);
  assert.match(detail, /listingId: product\.id, quantity,/);
  assert.match(detail, /setQuantity\(\(value\) => Math\.min\(maxQuantity, value \+ 1\)\)/);
});

test("catalog product detail displays stored catalog attributes without exposing arbitrary keys", () => {
  assert.match(detail, /product\.attributes\.series/);
  assert.match(detail, /product\.attributes\.model/);
  assert.match(detail, /product\.attributes\.year \?\? product\.attributes\.model_year/);
  assert.match(detail, /product\.attributes\.details/);
  assert.match(detail, /product\.attributes\.manufacturer_code/);
  assert.match(detail, /Product specifications/);
  assert.match(detail, /product\.storeType === "official"/);
  assert.match(detail, /product\.storeVerified/);
  assert.match(detail, /Toko terverifikasi/);
});
