import test from "node:test";
import assert from "node:assert/strict";
import { buildWhatsappUrl } from "../src/lib/whatsapp";

test("builds a WhatsApp link from a formatted international phone number", () => {
  assert.equal(
    buildWhatsappUrl("+62 (812) 3456-7890", "Halo, produk A & B?"),
    "https://wa.me/6281234567890?text=Halo%2C%20produk%20A%20%26%20B%3F",
  );
});

test("rejects phone numbers outside the supported digit length", () => {
  assert.equal(buildWhatsappUrl("0812345", "Hello"), null);
  assert.equal(buildWhatsappUrl("+1 (222) 333-4444 555 6666", "Hello"), null);
  assert.equal(buildWhatsappUrl(null, "Hello"), null);
});

