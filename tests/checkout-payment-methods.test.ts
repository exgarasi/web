import test from "node:test";
import assert from "node:assert/strict";
import { isManualPaymentMethodAvailable } from "../src/lib/checkout-payment-methods";

test("manual QRIS is offered only for IDR checkout", () => {
  assert.equal(isManualPaymentMethodAvailable("manual_qris", "IDR"), true);
  assert.equal(isManualPaymentMethodAvailable("manual_qris", "USD"), false);
});

test("manual bank transfer supports configured marketplace currencies", () => {
  assert.equal(isManualPaymentMethodAvailable("manual_bank_transfer", "IDR"), true);
  assert.equal(isManualPaymentMethodAvailable("manual_bank_transfer", "USD"), true);
});

test("unknown or missing cart currency exposes no manual payment method", () => {
  assert.equal(isManualPaymentMethodAvailable("manual_bank_transfer", null), false);
  assert.equal(isManualPaymentMethodAvailable("manual_qris", "EUR"), false);
});
