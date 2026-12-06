import { resolvePublicImageUrl } from "@/lib/image-url";

export type OrderItemQueryRow = {
  id: string;
  sub_order_number: string;
  store_name: string;
  product_title_snapshot: string;
  seller_sku_snapshot: string;
  condition_snapshot: string;
  quantity: number;
  unit_price_amount: string | number;
  line_total_amount: string | number;
  image_key: string | null;
  image_alt: string | null;
};

export type OrderItemDetail = {
  id: string;
  subOrderNumber: string;
  storeName: string;
  title: string;
  sku: string;
  condition: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
  imageUrl: string | null;
  imageAlt: string | null;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isOrderId(value: string) {
  return UUID_PATTERN.test(value);
}

export function formatOrderItemAmount(value: string, currency: string, locale: "id" | "en") {
  const code = currency.trim().toUpperCase();
  const amount = Number(value);
  if (!Number.isFinite(amount)) return `${value} ${code}`;
  try {
    return new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-US", {
      style: "currency",
      currency: code,
      maximumFractionDigits: code === "IDR" ? 0 : 2,
    }).format(amount);
  } catch {
    return `${value} ${code}`;
  }
}

export function mapOrderItemRow(row: OrderItemQueryRow): OrderItemDetail {
  return {
    id: String(row.id),
    subOrderNumber: String(row.sub_order_number),
    storeName: String(row.store_name),
    title: String(row.product_title_snapshot),
    sku: String(row.seller_sku_snapshot),
    condition: String(row.condition_snapshot),
    quantity: Number(row.quantity),
    unitPrice: String(row.unit_price_amount),
    lineTotal: String(row.line_total_amount),
    imageUrl: resolvePublicImageUrl(row.image_key),
    imageAlt: row.image_alt ? String(row.image_alt) : null,
  };
}
