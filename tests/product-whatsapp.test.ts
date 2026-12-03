import test from "node:test";
import assert from "node:assert/strict";
import { buildProductWhatsAppHref } from "../src/lib/product-whatsapp";

test("builds a per-seller WhatsApp link with store, product, and canonical product URL", () => {
  const href = buildProductWhatsAppHref({
    phone: "+62 851-2243-2243",
    storeName: "Diecast Corner",
    productName: "Figure Topless Street Man skala 1:64",
    productUrl: "https://exgarasi.id/catalog/228",
    locale: "en",
  });
  assert.ok(href);
  const url = new URL(href);
  assert.equal(url.hostname, "wa.me");
  assert.equal(url.pathname, "/6285122432243");
  assert.equal(url.searchParams.get("text"), "Hi Diecast Corner Studio, I have a question about this product: Figure Topless Street Man skala 1:64 — https://exgarasi.id/catalog/228");
});

test("uses Indonesian copy when the storefront locale is Indonesian", () => {
  const href = buildProductWhatsAppHref({
    phone: "081234567890",
    storeName: "Toko Diecast",
    productName: "Miniature 1:64",
    productUrl: "https://exgarasi.id/catalog/abc",
    locale: "id",
  });
  assert.ok(href);
  assert.match(new URL(href).searchParams.get("text") ?? "", /^Halo Toko Diecast,/);
});

test("does not create a WhatsApp link when the seller phone is absent or invalid", () => {
  const base = { storeName: "Store", productName: "Product", productUrl: "https://exgarasi.id/catalog/1", locale: "en" as const };
  assert.equal(buildProductWhatsAppHref({ ...base, phone: null }), null);
  assert.equal(buildProductWhatsAppHref({ ...base, phone: "+14155550123" }), null);
});

test("rejects non-web product URLs", () => {
  assert.equal(buildProductWhatsAppHref({
    phone: "081234567890",
    storeName: "Store",
    productName: "Product",
    productUrl: "javascript:alert(1)",
    locale: "en",
  }), null);
});
