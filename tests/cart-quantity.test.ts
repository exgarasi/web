import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getCartItemQuantityLimit, isValidCartItemQuantity, MAX_CART_ITEM_QUANTITY } from "../src/lib/cart-quantity";

const cartRoute = readFileSync(new URL("../src/app/api/cart/items/route.ts", import.meta.url), "utf8");
const listingRls = readFileSync(new URL("../database/0002_auth_rls.sql", import.meta.url), "utf8");
const listingWriteRls = readFileSync(new URL("../database/0005_least_privilege.sql", import.meta.url), "utf8");
const cartView = readFileSync(new URL("../src/app/cart/cart-view.tsx", import.meta.url), "utf8");
const productDetail = readFileSync(new URL("../src/app/catalog/product-detail.tsx", import.meta.url), "utf8");
const checkoutView = readFileSync(new URL("../src/app/checkout/checkout-view.tsx", import.meta.url), "utf8");

test("cart quantity limit respects stock and the transaction cap", () => {
  assert.equal(MAX_CART_ITEM_QUANTITY, 20);
  assert.equal(getCartItemQuantityLimit(0), 0);
  assert.equal(getCartItemQuantityLimit(7), 7);
  assert.equal(getCartItemQuantityLimit(60), 20);
  assert.equal(getCartItemQuantityLimit(7.8), 7);
  assert.equal(getCartItemQuantityLimit(Number.NaN), 0);
});

test("cart quantity validator accepts only integer quantities from one through the cap", () => {
  for (const quantity of [1, 10, 20]) assert.equal(isValidCartItemQuantity(quantity), true);
  for (const quantity of [0, -1, 1.5, 21, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(isValidCartItemQuantity(quantity), false);
  }
});

test("server rejects cumulative same-listing additions above the cap before mutating the cart", () => {
  assert.match(cartRoute, /if \(nextQuantity > MAX_CART_ITEM_QUANTITY\) throw new Error\("CART_ITEM_QUANTITY_LIMIT"\)/);
  assert.match(cartRoute, /CART_ITEM_QUANTITY_LIMIT/);
  assert.match(cartRoute, /\? 409 : 500/);
  assert.match(cartRoute, /!isValidCartItemQuantity\(quantity\)/);
  assert.match(cartRoute, /rawQuantity === undefined \? 1 : typeof rawQuantity === "number"/);
  assert.match(cartRoute, /typeof body\?\.quantity === "number" \? body\.quantity : Number\.NaN/);
});

test("buyer cart eligibility reads public listings without a seller-only row lock", () => {
  const eligibilityQuery = cartRoute.slice(cartRoute.indexOf("const listings ="), cartRoute.indexOf("if (!listings.length)"));
  assert.match(eligibilityQuery, /where l\.id=\$\{listingId\}::uuid and l\.status='active'\s+and s\.status='active' and p\.moderation_status='approved'/);
  assert.doesNotMatch(eligibilityQuery, /for update/i);
  assert.match(listingRls, /CREATE POLICY listings_public_or_store ON listings\s+FOR SELECT USING/);
  assert.match(listingWriteRls, /CREATE POLICY listings_store_update_fields ON public\.listings\s+FOR UPDATE USING \(public\.app_is_store_member\(store_id\) OR public\.app_is_admin\(\)\)/);
});

test("product detail and cart use the same stock-aware quantity cap", () => {
  assert.match(productDetail, /getCartItemQuantityLimit\(product\.stock\)/);
  assert.match(cartView, /getCartItemQuantityLimit\(item\.stock\)/);
  assert.match(cartView, /item\.quantity >= quantityLimit/);
  assert.match(cartView, /Maks\. \$\{quantityLimit\} per produk/);
});

test("product placeholder image stays within the responsive detail gallery", () => {
  assert.match(productDetail, /max-w-full break-words text-\[clamp\(1\.5rem,9vw,3\.75rem\)\]/);
});

test("checkout load errors show a retry and a return-to-cart action instead of a permanent spinner", () => {
  assert.match(checkoutView, /if \(!data && error\)/);
  assert.match(checkoutView, /onClick=\{\(\) => void load\(\)\}/);
  assert.match(checkoutView, /href="\/cart"/);
  assert.match(checkoutView, /if \(!data\) return <div role="status"/);
});

test("cart load errors do not masquerade as an empty cart and offer a retry", () => {
  assert.match(cartView, /items\.length === 0 && error/);
  assert.match(cartView, /Cart could not load/);
  assert.match(cartView, /Check your connection and try again/);
  assert.match(cartView, /onClick=\{\(\) => void load\(\)\}/);
});
