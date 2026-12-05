export type SellerCatalogProductInput = {
  storeId: string;
  title: string;
  description: string;
  category: string;
  sku: string;
  condition: "new" | "used" | "refurbished";
  price: string;
  currency: "IDR" | "USD";
  stock: string;
  brand: string;
  details: string;
  series: string;
  model: string;
  year: string;
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const skuPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const textField = (value: unknown, max: number) => typeof value === "string" && value.length <= max;

export function parseSellerCatalogProduct(value: unknown): SellerCatalogProductInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const fields = ["storeId", "title", "description", "category", "sku", "condition", "price", "currency", "stock"] as const;
  if (fields.some((field) => typeof body[field] !== "string")) return null;

  const input = {
    storeId: (body.storeId as string).trim(),
    title: (body.title as string).trim(),
    description: (body.description as string).trim(),
    category: (body.category as string).trim(),
    sku: (body.sku as string).trim(),
    condition: (body.condition as string),
    price: (body.price as string).trim(),
    currency: (body.currency as string),
    stock: (body.stock as string).trim(),
    brand: typeof body.brand === "string" ? body.brand.trim() : "",
    details: typeof body.details === "string" ? body.details.trim() : "",
    series: typeof body.series === "string" ? body.series.trim() : "",
    model: typeof body.model === "string" ? body.model.trim() : "",
    year: typeof body.year === "string" ? body.year.trim() : "",
  };

  if (!uuid.test(input.storeId)
    || input.title.length < 1 || input.title.length > 180
    || !textField(input.description, 5000)
    || input.category.length < 1 || input.category.length > 120
    || !skuPattern.test(input.sku)
    || !["new", "used", "refurbished"].includes(input.condition)
    || !/^[1-9][0-9]{0,17}$/.test(input.price)
    || !["IDR", "USD"].includes(input.currency)
    || !/^(0|[1-9][0-9]{0,9})$/.test(input.stock)
    || Number(input.stock) > 100000
    || !textField(input.brand, 120)
    || !textField(input.details, 5000)
    || !textField(input.series, 160)
    || !textField(input.model, 160)
    || !textField(input.year, 4)
    || (input.year !== "" && !/^\d{4}$/.test(input.year))) return null;

  return input as SellerCatalogProductInput;
}

export function isSellerCatalogWriteGrantUnavailable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const databaseError = error as { code?: unknown; message?: unknown };
  return databaseError.code === "42501"
    && typeof databaseError.message === "string"
    && /permission denied for function (?:public\.)?seller_bulk_upsert_listing/i.test(databaseError.message);
}
