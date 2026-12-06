export const SELLER_ORDER_STATUSES = [
  "pending_payment",
  "awaiting_fulfillment",
  "processing",
  "ready_to_ship",
  "shipped",
  "completed",
  "cancelled",
  "refunded",
] as const;

export type SellerOrderStatus = (typeof SELLER_ORDER_STATUSES)[number];

const SELLER_ORDER_STATUS_LABELS: Record<SellerOrderStatus, string> = {
  pending_payment: "Menunggu pembayaran",
  awaiting_fulfillment: "Menunggu diproses",
  processing: "Sedang diproses",
  ready_to_ship: "Siap dikirim",
  shipped: "Dikirim",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  refunded: "Dikembalikan",
};

const NEXT_SELLER_FULFILLMENT_STATUS: Partial<Record<SellerOrderStatus, SellerOrderStatus>> = {
  awaiting_fulfillment: "processing",
  processing: "ready_to_ship",
  ready_to_ship: "shipped",
};

export function getSellerOrderStatusLabel(status: string): string {
  return SELLER_ORDER_STATUS_LABELS[status as SellerOrderStatus] ?? status;
}

export function getNextSellerFulfillmentStatus(status: string): SellerOrderStatus | null {
  return NEXT_SELLER_FULFILLMENT_STATUS[status as SellerOrderStatus] ?? null;
}

export function parseSellerOrderStatus(value: string | string[] | undefined): SellerOrderStatus | "" {
  const candidate = Array.isArray(value) ? value[0] : value;
  return SELLER_ORDER_STATUSES.includes(candidate as SellerOrderStatus)
    ? (candidate as SellerOrderStatus)
    : "";
}


