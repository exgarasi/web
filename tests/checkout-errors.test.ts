import test from "node:test";
import assert from "node:assert/strict";
import { mapCheckoutFailure } from "../src/lib/checkout-errors";

test("maps the authoritative vehicle checkout rejection to a recoverable conflict", () => {
  const result = mapCheckoutFailure(new Error("VEHICLE_NOT_PURCHASABLE"));
  assert.deepEqual(result, {
    code: "VEHICLE_NOT_PURCHASABLE",
    status: 409,
    message: "Kendaraan hanya dapat ditanyakan langsung kepada penjual dan tidak dapat dibeli melalui checkout marketplace.",
  });
});

test("keeps unknown checkout failures generic and does not expose database details", () => {
  assert.deepEqual(mapCheckoutFailure(new Error("secret database connection detail")), {
    code: "CHECKOUT_FAILED",
    status: 500,
    message: "Terjadi kesalahan saat membuat pesanan.",
  });
});
