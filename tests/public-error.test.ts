import assert from "node:assert/strict";
import test from "node:test";
import { publicErrorMessage } from "../src/lib/public-error";

test("returns a mapped public message for a known application error", () => {
  assert.equal(
    publicErrorMessage(new Error("OUT_OF_STOCK"), "Unexpected error.", {
      OUT_OF_STOCK: "Stok produk habis.",
    }),
    "Stok produk habis.",
  );
});

test("does not expose unknown database or provider error details", () => {
  const internalError = new Error("duplicate key violates users_email_key: buyer@example.test");
  assert.equal(publicErrorMessage(internalError, "Permintaan gagal."), "Permintaan gagal.");
});

test("does not resolve inherited object keys as known error messages", () => {
  assert.equal(publicErrorMessage(new Error("toString"), "Permintaan gagal.", {}), "Permintaan gagal.");
});
