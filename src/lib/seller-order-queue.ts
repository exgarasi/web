export const SELLER_ORDER_STATUSES = [
  "awaiting_fulfillment",
  "processing",
  "ready_to_ship",
  "shipped",
  "completed",
  "cancelled",
  "refunded",
] as const;

export type SellerOrderStatus = (typeof SELLER_ORDER_STATUSES)[number];

export function parseSellerOrderStatus(value: string | string[] | undefined): SellerOrderStatus | "" {
  const candidate = Array.isArray(value) ? value[0] : value;
  return SELLER_ORDER_STATUSES.includes(candidate as SellerOrderStatus)
    ? (candidate as SellerOrderStatus)
    : "";
}

