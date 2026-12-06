import test from "node:test";
import assert from "node:assert/strict";
import { checkoutPaymentCurrencyError } from "../src/lib/checkout-payment-policy";

test("allows QRIS for an IDR cart", () => {
  assert.equal(checkoutPaymentCurrencyError("manual_qris", ["IDR"]), null);
  assert.equal(checkoutPaymentCurrencyError("manual_qris", [" idr "]), null);
});

test("rejects QRIS for a single-currency USD cart", () => {
  assert.equal(
    checkoutPaymentCurrencyError("manual_qris", ["USD"]),
    "PAYMENT_METHOD_CURRENCY_UNSUPPORTED",
  );
});

test("leaves mixed and empty carts to the atomic checkout RPC", () => {
  assert.equal(checkoutPaymentCurrencyError("manual_qris", []), null);
  assert.equal(checkoutPaymentCurrencyError("manual_qris", ["IDR", "USD"]), null);
});

test("does not invent a currency restriction for bank transfer", () => {
  assert.equal(checkoutPaymentCurrencyError("manual_bank_transfer", ["IDR"]), null);
  assert.equal(checkoutPaymentCurrencyError("manual_bank_transfer", ["USD"]), null);
});
