import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseSellerListingEditInput } from "../src/lib/seller-listing-edit";

const listingsPage = readFileSync(new URL("../src/app/seller/listings/page.tsx", import.meta.url), "utf8");
const editPage = readFileSync(new URL("../src/app/seller/listings/[listingId]/edit/page.tsx", import.meta.url), "utf8");
const updateRoute = readFileSync(new URL("../src/app/api/seller/listings/[listingId]/route.ts", import.meta.url), "utf8");
const imageRoute = readFileSync(new URL("../src/app/api/seller/listings/[listingId]/images/route.ts", import.meta.url), "utf8");
const catalogPage = readFileSync(new URL("../src/app/seller/catalog-products/new/page.tsx", import.meta.url), "utf8");

const valid = { sellerSku: "EXGM-001", title: "Miniature Classic Car", description: "Diecast 1:64", condition: "new", priceAmount: "250000", stock: "3" };

test("seller listing edit accepts a valid price, SKU and physical stock", () => {
  assert.deepEqual(parseSellerListingEditInput(valid), { ...valid, stock: 3 });
});

test("seller listing edit rejects malformed identifiers, money, stock, and oversized text", () => {
  for (const value of [
    { ...valid, sellerSku: "bad sku" },
    { ...valid, title: "x" },
    { ...valid, description: "x".repeat(5001) },
    { ...valid, priceAmount: "0" },
    { ...valid, priceAmount: "9223372036854775808" },
    { ...valid, stock: "0" },
    { ...valid, stock: "100001" },
    { ...valid, condition: "damaged" },
  ]) assert.equal(parseSellerListingEditInput(value), null);
});

test("seller listings expose edit only to listing managers", () => {
  assert.match(listingsPage, /Edit produk/);
  assert.match(listingsPage, /Boolean\(row\.can_manage_listing\)/);
  assert.match(editPage, /sm\.member_role in \('owner','manager','catalog'\)/);
  assert.match(editPage, /s\.owner_user_id=/);
});

test("edit API uses the existing ownership-checked RPC and maps reserved-stock conflicts", () => {
  assert.match(updateRoute, /public\.update_seller_catalog_listing\(/);
  assert.match(updateRoute, /STOCK_BELOW_RESERVED/);
  assert.match(updateRoute, /readSellerJsonBody\(request, 16 \* 1024\)/);
});

test("existing photo uploads remain bounded, seller-scoped and cap galleries at five", () => {
  assert.match(imageRoute, /MAX_FILES = 5/);
  assert.match(imageRoute, /l\.status <> 'archived'/);
  assert.match(imageRoute, /sm\.member_role in \('owner','manager','catalog'\)/);
  assert.match(imageRoute, /image_count\) \+ files\.length > MAX_FILES/);
  assert.match(imageRoute, /for update of l/);
});

test("catalog creation explains the active Admin-category prerequisite", () => {
  assert.match(catalogPage, /Belum ada kategori katalog aktif/);
  assert.match(catalogPage, /admin\.exgarasi\.id\/admin\/categories/);
});
