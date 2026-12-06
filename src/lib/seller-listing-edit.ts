export type SellerListingEditInput = {
  sellerSku: string;
  title: string;
  description: string;
  condition: "new" | "used" | "refurbished";
  priceAmount: string;
  stock: number;
};

const skuPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const maxBigint = BigInt("9223372036854775807");

export function parseSellerListingEditInput(value: unknown): SellerListingEditInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (["sellerSku", "title", "description", "condition", "priceAmount", "stock"].some((key) => typeof body[key] !== "string" && key !== "stock")) return null;
  const sellerSku = String(body.sellerSku).trim();
  const title = String(body.title).trim();
  const description = String(body.description).trim();
  const condition = String(body.condition);
  const priceAmount = String(body.priceAmount).trim();
  const stockText = typeof body.stock === "number" ? String(body.stock) : String(body.stock ?? "").trim();
  if (!skuPattern.test(sellerSku)
    || title.length < 5 || title.length > 160
    || description.length > 5000
    || !["new", "used", "refurbished"].includes(condition)
    || !/^[1-9][0-9]{0,18}$/.test(priceAmount)
    || BigInt(priceAmount) > maxBigint
    || !/^[1-9][0-9]{0,5}$/.test(stockText)
    || Number(stockText) > 100000) return null;
  return { sellerSku, title, description, condition: condition as SellerListingEditInput["condition"], priceAmount, stock: Number(stockText) };
}
