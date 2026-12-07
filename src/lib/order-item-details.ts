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
  image_keys: string[] | null;
  category_name: string | null;
  brand_name: string | null;
  product_attributes: Record<string, unknown> | null;
  listing_attributes: Record<string, unknown> | null;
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
  imageUrls: string[];
  categoryName: string | null;
  brandName: string | null;
  productDetails: { key: string; labelId: string; labelEn: string; valueId: string; valueEn: string }[];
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

const productDetailFields = [
  ["make", "Merek", "Make"],
  ["model", "Model", "Model"],
  ["year", "Tahun", "Year"],
  ["variant", "Varian", "Variant"],
  ["scale", "Skala", "Scale"],
  ["series", "Seri", "Series"],
  ["color", "Warna", "Color"],
  ["manufacturer_code", "Kode pabrikan", "Manufacturer code"],
  ["mileage_km", "Kilometer", "Mileage"],
  ["transmission", "Transmisi", "Transmission"],
  ["fuel_type", "Bahan bakar", "Fuel type"],
  ["engine_capacity_cc", "Kapasitas mesin", "Engine capacity"],
  ["body_type", "Tipe kendaraan", "Body type"],
  ["location_city", "Lokasi", "Location"],
  ["document_status", "Status dokumen", "Document status"],
  ["details", "Detail tambahan", "Additional details"],
] as const;

function mapProductDetails(row: OrderItemQueryRow) {
  const attributes = { ...(row.product_attributes ?? {}), ...(row.listing_attributes ?? {}) };
  const details: OrderItemDetail["productDetails"] = productDetailFields.flatMap(([key, labelId, labelEn]) => {
    const rawValue = key === "year" ? attributes.year ?? attributes.model_year : attributes[key];
    if (!(typeof rawValue === "string" || typeof rawValue === "number") || String(rawValue).trim() === "") return [];
    const value = String(rawValue).trim();
    const localized = (options: Record<string, [string, string]>) => options[value] ?? [value, value];
    const [valueId, valueEn] = key === "mileage_km" ? [`${value} km`, `${value} km`]
      : key === "engine_capacity_cc" ? [`${value} cc`, `${value} cc`]
      : key === "transmission" ? localized({ manual: ["Manual", "Manual"], automatic: ["Otomatis", "Automatic"], semi_automatic: ["Semi otomatis", "Semi-automatic"], other: ["Lainnya", "Other"] })
      : key === "fuel_type" ? localized({ gasoline: ["Bensin", "Gasoline"], diesel: ["Diesel", "Diesel"], electric: ["Listrik", "Electric"], hybrid: ["Hybrid", "Hybrid"], other: ["Lainnya", "Other"] })
      : key === "document_status" ? localized({ complete: ["Lengkap", "Complete"], incomplete: ["Tidak lengkap", "Incomplete"], unknown: ["Belum diketahui", "Unknown"] })
      : key === "body_type" ? [value.replaceAll("_", " "), value.replaceAll("_", " ")]
      : [value, value];
    return [{ key, labelId, labelEn, valueId, valueEn }];
  });
  if (attributes.negotiable === true) details.push({ key: "negotiable", labelId: "Harga bisa dinegosiasikan", labelEn: "Negotiable", valueId: "Ya", valueEn: "Yes" });
  return details;
}

export function mapOrderItemRow(row: OrderItemQueryRow): OrderItemDetail {
  const imageUrls = (Array.isArray(row.image_keys) ? row.image_keys : row.image_key ? [row.image_key] : [])
    .map((key) => resolvePublicImageUrl(key))
    .filter((url): url is string => Boolean(url));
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
    imageUrl: imageUrls[0] ?? null,
    imageAlt: row.image_alt ? String(row.image_alt) : null,
    imageUrls,
    categoryName: row.category_name ? String(row.category_name) : null,
    brandName: row.brand_name ? String(row.brand_name) : null,
    productDetails: mapProductDetails(row),
  };
}
