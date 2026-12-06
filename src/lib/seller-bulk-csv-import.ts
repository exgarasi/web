import { parseSellerCatalogProduct, type SellerCatalogProductInput } from "./seller-catalog-product";

export const SELLER_BULK_CSV_MAX_ROWS = 100;
export const SELLER_BULK_CSV_MAX_BYTES = 2 * 1024 * 1024;
export const SELLER_BULK_CSV_REQUIRED_COLUMNS = ["title", "category", "sku", "condition", "price", "currency", "stock"] as const;
export const SELLER_BULK_CSV_IMAGE_COLUMNS = ["image_1", "image_2", "image_3", "image_4", "image_5"] as const;
const ALLOWED_COLUMNS = new Set([
  "listing_id", "title", "description", "details", "category", "sku", "brand", "series",
  "model", "year", "condition", "price", "currency", "stock", ...SELLER_BULK_CSV_IMAGE_COLUMNS,
]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IMAGE_KEY = /^seller-media\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(?:jpg|jpeg|png|webp)$/i;

export type SellerBulkCsvIssue = { rowNumber?: number; field?: string; message: string };
export type SellerBulkCsvProduct = {
  rowNumber: number;
  listingId: string | null;
  product: SellerCatalogProductInput;
  imageKeys: string[];
};
export type SellerBulkCsvParseResult =
  | { ok: true; products: SellerBulkCsvProduct[] }
  | { ok: false; issues: SellerBulkCsvIssue[] };

function parseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let closedQuote = false;
  const pushRow = () => {
    row.push(cell);
    if (row.some((value) => value.trim() !== "")) rows.push(row);
    row = [];
    cell = "";
    closedQuote = false;
  };

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') { cell += '"'; i += 1; }
      else if (char === '"') { quoted = false; closedQuote = true; }
      else cell += char;
      continue;
    }
    if (closedQuote) {
      if (char === ",") { row.push(cell); cell = ""; closedQuote = false; }
      else if (char === "\n") pushRow();
      else if (char === "\r" && input[i + 1] === "\n") { i += 1; pushRow(); }
      else if (char !== " " && char !== "\t") throw new Error("Tanda kutip CSV tidak diikuti pemisah kolom.");
      continue;
    }
    if (char === '"' && cell.length === 0) quoted = true;
    else if (char === '"') throw new Error("Tanda kutip CSV tidak valid.");
    else if (char === ",") { row.push(cell); cell = ""; }
    else if (char === "\n") pushRow();
    else if (char === "\r" && input[i + 1] === "\n") { i += 1; pushRow(); }
    else cell += char;
  }
  if (quoted) throw new Error("CSV memiliki tanda kutip yang tidak ditutup.");
  if (cell.length || row.length || closedQuote) pushRow();
  return rows;
}

export function sellerBulkCsvImageKey(value: string, storeId: string, mediaBaseUrl: string): string | null {
  if (!value) return "";
  try {
    const base = new URL(mediaBaseUrl);
    const url = new URL(value);
    if (base.protocol !== "https:" || url.protocol !== "https:" || url.origin !== base.origin
      || url.username || url.password || url.search || url.hash) return null;
    const key = url.pathname.split("/").filter(Boolean).map(decodeURIComponent).join("/");
    if (!IMAGE_KEY.test(key) || !key.startsWith(`seller-media/${storeId}/`)) return null;
    return key;
  } catch {
    return null;
  }
}

export function parseSellerBulkCsv(
  input: string,
  storeId: string,
  mediaBaseUrl = "https://media.exgarasi.id",
): SellerBulkCsvParseResult {
  let parsed: string[][];
  try {
    parsed = parseCsv(input.replace(/^\uFEFF/, ""));
  } catch (error) {
    return { ok: false, issues: [{ message: error instanceof Error ? error.message : "Format CSV tidak valid." }] };
  }
  if (parsed.length < 2) return { ok: false, issues: [{ message: "CSV belum berisi baris produk." }] };
  if (parsed.length - 1 > SELLER_BULK_CSV_MAX_ROWS) {
    return { ok: false, issues: [{ message: `Maksimal ${SELLER_BULK_CSV_MAX_ROWS} produk per impor.` }] };
  }

  const headers = parsed[0].map((header) => header.trim().toLowerCase());
  if (new Set(headers).size !== headers.length) return { ok: false, issues: [{ message: "Nama kolom CSV tidak boleh duplikat." }] };
  const unknown = headers.filter((header) => !ALLOWED_COLUMNS.has(header));
  const missing = SELLER_BULK_CSV_REQUIRED_COLUMNS.filter((header) => !headers.includes(header));
  if (unknown.length || missing.length) {
    return { ok: false, issues: [{ message: `Header CSV tidak sesuai template.${missing.length ? ` Kolom wajib: ${missing.join(", ")}.` : ""}${unknown.length ? ` Kolom tidak dikenal: ${unknown.join(", ")}.` : ""}` }] };
  }

  const issues: SellerBulkCsvIssue[] = [];
  const products: SellerBulkCsvProduct[] = [];
  const seenSkus = new Set<string>();
  const seenListingIds = new Set<string>();
  for (const [index, values] of parsed.slice(1).entries()) {
    const rowNumber = index + 2;
    const data: Record<string, string> = {};
    headers.forEach((header, column) => { data[header] = (values[column] ?? "").trim(); });
    if (values.length !== headers.length) {
      issues.push({ rowNumber, field: "_row", message: `Jumlah kolom tidak sesuai header (ditemukan ${values.length}, seharusnya ${headers.length}).` });
      continue;
    }
    const listingId = data.listing_id || null;
    if (listingId && !UUID.test(listingId)) issues.push({ rowNumber, field: "listing_id", message: "ID listing tidak valid." });
    if (listingId && seenListingIds.has(listingId.toLowerCase())) issues.push({ rowNumber, field: "listing_id", message: "Listing yang sama muncul lebih dari sekali di file." });
    if (listingId) seenListingIds.add(listingId.toLowerCase());

    const skuKey = data.sku?.toLowerCase() ?? "";
    if (skuKey && seenSkus.has(skuKey)) issues.push({ rowNumber, field: "sku", message: "SKU duplikat di dalam file CSV." });
    if (skuKey) seenSkus.add(skuKey);

    const product = parseSellerCatalogProduct({
      storeId,
      title: data.title ?? "",
      description: data.description ?? "",
      details: data.details ?? "",
      category: data.category ?? "",
      sku: data.sku ?? "",
      brand: data.brand ?? "",
      series: data.series ?? "",
      model: data.model ?? "",
      year: data.year ?? "",
      condition: (data.condition ?? "").toLowerCase(),
      price: data.price ?? "",
      currency: (data.currency ?? "").toUpperCase(),
      stock: data.stock ?? "",
    });
    if (!product) issues.push({ rowNumber, field: "product", message: "Periksa judul, kategori, SKU, kondisi, harga, mata uang, stok, dan detail produk." });

    const imageKeys: string[] = [];
    for (const field of SELLER_BULK_CSV_IMAGE_COLUMNS) {
      const value = data[field] ?? "";
      if (!value) continue;
      const key = sellerBulkCsvImageKey(value, storeId, mediaBaseUrl);
      if (!key) issues.push({ rowNumber, field, message: "CSV hanya menerima foto yang sudah ada di Media EXGARASI untuk toko ini. Unggah URL/foto eksternal melalui halaman produk." });
      else imageKeys.push(key);
    }
    if (imageKeys.length > 5) issues.push({ rowNumber, field: "image_1..image_5", message: "Maksimal lima foto per produk." });
    if (product && (!listingId || UUID.test(listingId))) products.push({ rowNumber, listingId, product, imageKeys });
  }
  if (issues.length) return { ok: false, issues };
  return { ok: true, products };
}

