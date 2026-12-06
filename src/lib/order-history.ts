export const ORDER_HISTORY_PAGE_SIZE = 20;

export function parseOrderHistoryPage(value: string | string[] | undefined) {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!candidate || !/^\d{1,4}$/.test(candidate)) return 1;
  const page = Number(candidate);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

export function sliceOrderHistoryPage<T>(rows: T[], pageSize = ORDER_HISTORY_PAGE_SIZE) {
  return { orders: rows.slice(0, pageSize), hasNextPage: rows.length > pageSize };
}

export function formatOrderHistoryCurrency(amount: number, currency: string, locale: "id" | "en") {
  const code = currency.trim().toUpperCase();
  if (code !== "IDR" && code !== "USD") return `${amount} ${currency}`;
  try {
    return new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-US", {
      style: "currency",
      currency: code,
      maximumFractionDigits: code === "IDR" ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount} ${code}`;
  }
}

export function formatOrderHistoryDate(value: string, locale: "id" | "en") {
  return new Date(value).toLocaleString(locale === "id" ? "id-ID" : "en-US");
}
