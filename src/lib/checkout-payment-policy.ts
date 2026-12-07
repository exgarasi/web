export type ManualCheckoutMethod = "manual_qris" | "manual_bank_transfer";

/**
 * Return a stable checkout error only for a single-currency QRIS cart that
 * violates the documented IDR-only rule. Empty and mixed carts are left to
 * the atomic checkout RPC so their existing authoritative errors are preserved.
 */
export function checkoutPaymentCurrencyError(
  paymentMethod: ManualCheckoutMethod,
  currencies: readonly string[],
): "PAYMENT_METHOD_CURRENCY_UNSUPPORTED" | null {
  if (paymentMethod !== "manual_qris") return null;

  const normalized = [...new Set(currencies.map((currency) => currency.trim().toUpperCase()).filter(Boolean))];
  if (normalized.length !== 1 || normalized[0] === "IDR") return null;

  return "PAYMENT_METHOD_CURRENCY_UNSUPPORTED";
}
