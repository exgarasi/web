export function isValidWhatsAppOtp(value: unknown): value is string {
  return typeof value === "string" && /^\d{6}$/.test(value);
}

export function maskWhatsAppPhone(phone: string): string {
  return phone.replace(/^(\+62\d{2})\d+(\d{3})$/, "$1••••$2");
}
