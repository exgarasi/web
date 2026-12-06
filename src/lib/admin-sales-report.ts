export const ADMIN_SALES_STATUSES = [
  "paid",
  "processing",
  "partially_shipped",
  "shipped",
  "completed",
] as const;

export type AdminSalesDateRange = { from: string; to: string };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function isRealIsoDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function defaultRange(now: Date): AdminSalesDateRange {
  const to = now.toISOString().slice(0, 10);
  return { from: `${to.slice(0, 7)}-01`, to };
}

export function parseAdminSalesDateRange(
  fromValue: string | string[] | undefined,
  toValue: string | string[] | undefined,
  now = new Date(),
): { range: AdminSalesDateRange; error: string | null } {
  const fallback = defaultRange(now);
  const from = first(fromValue);
  const to = first(toValue);
  if (!isRealIsoDate(from) || !isRealIsoDate(to)) {
    return { range: fallback, error: from === undefined && to === undefined ? null : "Pilih rentang tanggal yang valid." };
  }
  const span = (Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / 86_400_000;
  if (span < 0) return { range: fallback, error: "Tanggal awal harus sebelum atau sama dengan tanggal akhir." };
  if (span > 365) return { range: fallback, error: "Rentang laporan maksimal 366 hari." };
  return { range: { from, to }, error: null };
}

export function canReadAdminSales(roles: readonly string[]): boolean {
  return roles.includes("admin") || roles.includes("super_admin");
}
