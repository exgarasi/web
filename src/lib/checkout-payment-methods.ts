export type ManualPaymentMethod = "manual_bank_transfer" | "manual_qris";

export function isManualPaymentMethodAvailable(method: ManualPaymentMethod, currency: string | null | undefined) {
  const normalizedCurrency = currency?.trim().toUpperCase();
  if (normalizedCurrency !== "IDR" && normalizedCurrency !== "USD") return false;
  if (method === "manual_qris") return normalizedCurrency === "IDR";
  return method === "manual_bank_transfer";
}
