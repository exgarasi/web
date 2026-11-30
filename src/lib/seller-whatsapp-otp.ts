export function isValidWhatsAppOtp(value: unknown): value is string {
  return typeof value === "string" && /^\d{6}$/.test(value);
}

export function maskWhatsAppPhone(phone: string): string {
  return phone.replace(/^(\+62\d{2})\d+(\d{3})$/, "$1••••$2");
}

export function normalizeWhatsAppPhone(value: string): string | null {
  const digits = value.replace(/[^0-9]/g, "");
  if (/^08[0-9]{8,11}$/.test(digits)) return `+62${digits.slice(1)}`;
  if (/^628[0-9]{8,11}$/.test(digits)) return `+${digits}`;
  if (/^8[0-9]{8,11}$/.test(digits)) return `+62${digits}`;
  return null;
}
