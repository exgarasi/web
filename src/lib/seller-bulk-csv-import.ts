import { parseSellerCatalogProduct, validateSellerCatalogProduct, type SellerCatalogProductInput } from "./seller-catalog-product";
import { inspectImageHeader } from "./image-header";

export const SELLER_BULK_CSV_MAX_ROWS = 100;
export const SELLER_BULK_CSV_MAX_BYTES = 2 * 1024 * 1024;
export const SELLER_BULK_CSV_MAX_IMAGE_FILES = 100;
export const SELLER_BULK_CSV_MAX_IMAGE_FILE_BYTES = 8 * 1024 * 1024;
export const SELLER_BULK_CSV_MAX_IMAGE_BYTES = 20 * 1024 * 1024;
export const SELLER_BULK_CSV_REQUIRED_COLUMNS = ["title", "category_id", "sku", "condition", "price", "currency", "stock"] as const;
export const SELLER_BULK_CSV_IMAGE_COLUMNS = ["image_1", "image_2", "image_3", "image_4", "image_5"] as const;
const ALLOWED_COLUMNS = new Set([
  "title", "description", "details", "category_id", "category", "sku", "brand", "series",
  "model", "year", "condition", "price", "currency", "stock", ...SELLER_BULK_CSV_IMAGE_COLUMNS,
]);
const IMAGE_KEY = /^seller-media\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(?:jpg|jpeg|png|webp)$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_IMAGE_FILENAME = /^[^/\\\u0000-\u001f]{1,180}\.(?:jpe?g|png|webp)$/i;

export type SellerBulkCsvIssue = { rowNumber?: number; field?: string; message: string };
export type SellerBulkCsvStoreAccess = { status: unknown; isOwner: unknown; memberRole: unknown };
export type SellerBulkCsvProduct = {
  rowNumber: number;
  categoryId: string;
  product: SellerCatalogProductInput;
  imageRefs: Array<{ kind: "existing"; value: string } | { kind: "upload"; value: string }>;
};
export type SellerBulkCsvParseResult =
  | { ok: true; products: SellerBulkCsvProduct[] }
  | { ok: false; issues: SellerBulkCsvIssue[] };

export function isAllowedSellerBulkCsvStoreAccess(access: SellerBulkCsvStoreAccess): boolean {
  if (access.status !== "active") return false;
  if (access.isOwner === true) return true;
  return typeof access.memberRole === "string"
    && ["owner", "manager", "catalog"].includes(access.memberRole);
}

export function isSellerBulkImportOutcomeUnknown(state: {
  requestStarted: boolean;
  responseParsed: boolean;
  serverReportedUnknown?: boolean;
}): boolean {
  return state.serverReportedUnknown === true || (state.requestStarted && !state.responseParsed);
}

export async function validateSellerBulkCsvImageFiles(files: readonly File[]) {
  const issues: SellerBulkCsvIssue[] = [];
  const filesByName = new Map<string, File>();
  let totalBytes = 0;
  if (files.length > SELLER_BULK_CSV_MAX_IMAGE_FILES) {
    issues.push({ field: "images", message: `Pilih maksimal ${SELLER_BULK_CSV_MAX_IMAGE_FILES} foto per impor.` });
    return { filesByName, issues };
  }
  for (const file of files) {
    totalBytes += file.size;
    if (!SAFE_IMAGE_FILENAME.test(file.name)) {
      issues.push({ field: "images", message: `Nama file “${file.name.slice(0, 80)}” harus berupa nama sederhana dengan ekstensi JPG, PNG, atau WebP.` });
      continue;
    }
    if (file.size < 1 || file.size > SELLER_BULK_CSV_MAX_IMAGE_FILE_BYTES) {
      issues.push({ field: file.name, message: "Setiap foto harus berukuran 1 byte sampai 8 MB." });
      continue;
    }
    const name = file.name.toLowerCase();
    if (filesByName.has(name)) {
      issues.push({ field: file.name, message: "Nama file foto duplikat; ubah nama agar pemetaan CSV tidak ambigu." });
      continue;
    }
    const detected = inspectImageHeader(new Uint8Array(await file.arrayBuffer()));
    if (!detected) {
      issues.push({ field: file.name, message: "Isi file bukan gambar JPG, PNG, atau WebP valid, atau dimensinya terlalu besar." });
      continue;
    }
    filesByName.set(name, file);
  }
  if (totalBytes > SELLER_BULK_CSV_MAX_IMAGE_BYTES) {
    issues.push({ field: "images", message: "Total ukuran foto maksimal 20 MB per impor." });
  }
  return { filesByName, issues };
}

export function resolveSellerBulkCsvImageRefs(
  references: SellerBulkCsvProduct["imageRefs"],
  uploadedKeysByName: ReadonlyMap<string, string>,
): string[] {
  return references.map((reference) => {
    if (reference.kind === "existing") return reference.value;
    const key = uploadedKeysByName.get(reference.value.toLowerCase());
    if (!key) throw new Error("CSV_IMAGE_UPLOAD_KEY_MISSING");
    return key;
  });
}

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
  uploadedImageNames: ReadonlySet<string> = new Set(),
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
  const uploadedImageOwners = new Map<string, number>();
  const usedUploadedImageNames = new Set<string>();
  for (const [index, values] of parsed.slice(1).entries()) {
    const rowNumber = index + 2;
    const data: Record<string, string> = {};
    headers.forEach((header, column) => { data[header] = (values[column] ?? "").trim(); });
    if (values.length !== headers.length) {
      issues.push({ rowNumber, field: "_row", message: `Jumlah kolom tidak sesuai header (ditemukan ${values.length}, seharusnya ${headers.length}).` });
      continue;
    }
    const skuKey = data.sku?.toLowerCase() ?? "";
    if (skuKey && seenSkus.has(skuKey)) issues.push({ rowNumber, field: "sku", message: "SKU duplikat di dalam file CSV." });
    if (skuKey) seenSkus.add(skuKey);

    const categoryId = data.category_id ?? "";
    if (categoryId && !UUID.test(categoryId)) issues.push({ rowNumber, field: "category_id", message: "Gunakan ID kategori UUID dari daftar kategori aktif Seller." });

    const productInput = {
      storeId,
      title: data.title ?? "",
      description: data.description ?? "",
      details: data.details ?? "",
      category: categoryId,
      sku: data.sku ?? "",
      brand: data.brand ?? "",
      series: data.series ?? "",
      model: data.model ?? "",
      year: data.year ?? "",
      condition: (data.condition ?? "").toLowerCase(),
      price: data.price ?? "",
      currency: (data.currency ?? "").toUpperCase(),
      stock: data.stock ?? "",
    };
    const product = parseSellerCatalogProduct(productInput);
    if (!product) issues.push(...validateSellerCatalogProduct(productInput).map((issue) => ({ rowNumber, ...issue })));

    const imageRefs: SellerBulkCsvProduct["imageRefs"] = [];
    const rowImageNames = new Set<string>();
    for (const field of SELLER_BULK_CSV_IMAGE_COLUMNS) {
      const value = data[field] ?? "";
      if (!value) continue;
      const key = sellerBulkCsvImageKey(value, storeId, mediaBaseUrl);
      if (key) imageRefs.push({ kind: "existing", value: key });
      else if (SAFE_IMAGE_FILENAME.test(value) && uploadedImageNames.has(value.toLowerCase())) {
        const name = value.toLowerCase();
        if (rowImageNames.has(name)) {
          issues.push({ rowNumber, field, message: "Foto yang sama tidak boleh dipetakan dua kali pada satu produk." });
          continue;
        }
        const ownerRow = uploadedImageOwners.get(name);
        if (ownerRow !== undefined && ownerRow !== rowNumber) {
          issues.push({ rowNumber, field, message: `File foto sudah dipetakan pada baris ${ownerRow}; setiap file unggahan harus dipakai oleh satu produk.` });
          continue;
        }
        uploadedImageOwners.set(name, rowNumber);
        usedUploadedImageNames.add(name);
        rowImageNames.add(name);
        imageRefs.push({ kind: "upload", value });
      }
      else issues.push({ rowNumber, field, message: "Isi dengan nama file foto yang dipilih bersama CSV, atau URL Media EXGARASI untuk toko ini. URL eksternal tidak dapat diambil server." });
    }
    if (imageRefs.length > 5) issues.push({ rowNumber, field: "image_1..image_5", message: "Maksimal lima foto per produk." });
    if (product && UUID.test(categoryId)) products.push({ rowNumber, categoryId, product, imageRefs });
  }
  for (const name of uploadedImageNames) {
    if (!usedUploadedImageNames.has(name.toLowerCase())) issues.push({ field: "images", message: `Foto “${name}” tidak dipetakan pada kolom image_1–image_5.` });
  }
  if (issues.length) return { ok: false, issues };
  return { ok: true, products };
}
