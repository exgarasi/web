import { parseSellerCatalogProduct, validateSellerCatalogProduct, type SellerCatalogProductInput } from "./seller-catalog-product";
import { inspectImageHeader } from "./image-header";

export const SELLER_BULK_CSV_MAX_ROWS = 100;
export const SELLER_BULK_CSV_MAX_BYTES = 2 * 1024 * 1024;
export const SELLER_BULK_CSV_MAX_IMAGE_FILES = 200;
export const SELLER_BULK_CSV_MAX_DRIVE_IMAGES = 200;
export const SELLER_BULK_CSV_MAX_LOCAL_IMAGE_FILES = 100;
export const SELLER_BULK_CSV_IMPORT_BATCH_MAX_IMAGE_FILES = 100;
export const SELLER_BULK_CSV_IMPORT_BATCH_MAX_DRIVE_IMAGES = 10;
export const SELLER_BULK_CSV_MAX_IMAGE_FILE_BYTES = 8 * 1024 * 1024;
export const SELLER_BULK_CSV_MAX_IMAGE_BYTES = 20 * 1024 * 1024;
export const SELLER_BULK_CSV_DRIVE_BATCH_TIMEOUT_MS = 60_000;
export const SELLER_BULK_CSV_REQUIRED_COLUMNS = ["title", "category_id", "sku", "condition", "price", "currency", "stock"] as const;
export const SELLER_BULK_CSV_IMAGE_COLUMNS = ["image_1", "image_2", "image_3", "image_4", "image_5"] as const;
export const SELLER_BULK_CSV_EXPORT_HEADERS = [
  "title", "category_id", "sku", "condition", "price", "currency", "stock", "description", "details", "category",
  "brand", "series", "model", "year", ...SELLER_BULK_CSV_IMAGE_COLUMNS,
] as const;

export function sellerBulkCsvExportValues(row: {
  title: unknown;
  category_id: unknown;
  sku: unknown;
  condition: unknown;
  price: unknown;
  currency: unknown;
  stock: unknown;
  description: unknown;
  details: unknown;
  category: unknown;
  brand: unknown;
  series: unknown;
  model: unknown;
  year: unknown;
}, images: readonly string[]): unknown[] {
  return [
    row.title, row.category_id, row.sku, row.condition, row.price, row.currency, row.stock,
    row.description, row.details, row.category, row.brand, row.series, row.model, row.year,
    ...Array.from({ length: 5 }, (_, index) => images[index] ?? ""),
  ];
}

const ALLOWED_COLUMNS = new Set([
  "title", "description", "details", "category_id", "category", "sku", "brand", "series",
  "model", "year", "condition", "price", "currency", "stock", ...SELLER_BULK_CSV_IMAGE_COLUMNS,
]);
const IMAGE_KEY = /^seller-media\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(?:jpg|jpeg|png|webp)$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_IMAGE_FILENAME = /^[^/\\\u0000-\u001f]{1,180}\.(?:jpe?g|png|webp)$/i;
const GOOGLE_DRIVE_FILE_ID = /^[A-Za-z0-9_-]{10,200}$/;
const GOOGLE_DRIVE_REDIRECT_HOSTS = new Set([
  "drive.google.com", "docs.google.com", "drive.usercontent.google.com", "lh3.googleusercontent.com",
]);

export type SellerBulkCsvImageRef =
  | { kind: "existing"; value: string }
  | { kind: "upload"; value: string }
  | { kind: "google-drive"; value: string };

export function sellerBulkCsvSelectionError(file: { name: string; size: number }, kind: "csv" | "image"): string | null {
  if (kind === "csv") {
    if (!file.name.toLowerCase().endsWith(".csv")) return "File ini bukan CSV. Pilih file .csv pada kolom File CSV.";
    if (file.size < 1) return "File CSV kosong.";
    if (file.size > SELLER_BULK_CSV_MAX_BYTES) return "Ukuran CSV maksimal 2 MB.";
    return null;
  }
  if (file.name.toLowerCase().endsWith(".csv")) return "Ini file CSV. Pilih pada kolom File CSV, bukan Foto produk.";
  if (!SAFE_IMAGE_FILENAME.test(file.name)) return "Foto harus berupa file JPG, PNG, atau WebP.";
  if (file.size < 1 || file.size > SELLER_BULK_CSV_MAX_IMAGE_FILE_BYTES) return "Setiap foto harus berukuran 1 byte sampai 8 MB.";
  return null;
}

export type SellerBulkCsvIssue = { rowNumber?: number; field?: string; message: string };
export type SellerBulkCsvStoreAccess = { status: unknown; isOwner: unknown; memberRole: unknown };
export type SellerBulkCsvProduct = {
  rowNumber: number;
  categoryId: string;
  product: SellerCatalogProductInput;
  imageRefs: SellerBulkCsvImageRef[];
};
export type SellerBulkCsvParseResult =
  | { ok: true; products: SellerBulkCsvProduct[]; issues: [] }
  | { ok: false; issues: SellerBulkCsvIssue[]; products?: SellerBulkCsvProduct[] };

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

export function sellerBulkCsvGoogleDriveFileId(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash
      || !["drive.google.com", "docs.google.com"].includes(url.hostname)) return null;
    let id = "";
    if (url.pathname === "/uc" && url.searchParams.get("export") === "download") {
      id = url.searchParams.get("id") ?? "";
    } else {
      const match = url.hostname === "drive.google.com"
        ? url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]{10,200})\/(?:view|preview)\/?$/)
        : null;
      id = match?.[1] ?? "";
    }
    return GOOGLE_DRIVE_FILE_ID.test(id) ? id : null;
  } catch {
    return null;
  }
}

async function readGoogleDriveResponse(response: Response): Promise<Uint8Array> {
  const contentLength = Number(response.headers.get("content-length") ?? 0);
  if (contentLength > SELLER_BULK_CSV_MAX_IMAGE_FILE_BYTES) throw new Error("GOOGLE_DRIVE_IMAGE_TOO_LARGE");
  const contentType = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (contentType === "text/html" || contentType === "application/json") throw new Error("GOOGLE_DRIVE_IMAGE_UNAVAILABLE");
  const reader = response.body?.getReader();
  if (!reader) throw new Error("GOOGLE_DRIVE_IMAGE_UNAVAILABLE");
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > SELLER_BULK_CSV_MAX_IMAGE_FILE_BYTES) {
        await reader.cancel();
        throw new Error("GOOGLE_DRIVE_IMAGE_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

export async function downloadSellerGoogleDriveImage(
  fileId: string,
  fetcher: typeof fetch = fetch,
  batchSignal?: AbortSignal,
): Promise<{ bytes: Uint8Array; mime: string; extension: string }> {
  if (!GOOGLE_DRIVE_FILE_ID.test(fileId)) throw new Error("GOOGLE_DRIVE_IMAGE_UNAVAILABLE");
  let url = new URL(`https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`);
  let response: Response | undefined;
  const signal = batchSignal
    ? AbortSignal.any([batchSignal, AbortSignal.timeout(20_000)])
    : AbortSignal.timeout(20_000);
  try {
    for (let redirects = 0; redirects <= 3; redirects += 1) {
      response = await fetcher(url, { redirect: "manual", signal });
      if (![301, 302, 303, 307, 308].includes(response.status)) break;
      const location = response.headers.get("location");
      if (!location || redirects === 3) throw new Error("GOOGLE_DRIVE_IMAGE_UNAVAILABLE");
      const next = new URL(location, url);
      if (next.protocol !== "https:" || next.username || next.password || next.port || !GOOGLE_DRIVE_REDIRECT_HOSTS.has(next.hostname)) {
        throw new Error("GOOGLE_DRIVE_IMAGE_UNAVAILABLE");
      }
      url = next;
    }
    if (!response?.ok) throw new Error("GOOGLE_DRIVE_IMAGE_UNAVAILABLE");
    const bytes = await readGoogleDriveResponse(response);
    const detected = inspectImageHeader(bytes);
    if (!detected) throw new Error("INVALID_IMAGE_CONTENT");
    return { bytes, mime: detected.mime, extension: detected.extension };
  } catch (error) {
    if (batchSignal?.aborted) throw new Error("GOOGLE_DRIVE_BATCH_TIMEOUT");
    if (error instanceof Error && error.message === "GOOGLE_DRIVE_IMAGE_TOO_LARGE") throw error;
    if (error instanceof Error && error.message === "INVALID_IMAGE_CONTENT") throw error;
    throw new Error("GOOGLE_DRIVE_IMAGE_UNAVAILABLE");
  }
}

export async function validateSellerBulkCsvImageFiles(files: readonly File[]) {
  const issues: SellerBulkCsvIssue[] = [];
  const filesByName = new Map<string, File>();
  let totalBytes = 0;
  if (files.length > SELLER_BULK_CSV_MAX_LOCAL_IMAGE_FILES) {
    issues.push({ field: "images", message: "Pilih maksimal 100 foto lokal per batch." });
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
  uploadedDriveKeysById: ReadonlyMap<string, string> = new Map(),
): string[] {
  return references.map((reference) => {
    if (reference.kind === "existing") return reference.value;
    const key = reference.kind === "google-drive"
      ? uploadedDriveKeysById.get(reference.value)
      : uploadedKeysByName.get(reference.value.toLowerCase());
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

export type SellerBulkCsvImportBatch = {
  csv: string;
  sourceRowNumbers: number[];
  imageNames: string[];
  driveCount: number;
};

function serializeCsv(rows: readonly string[][]): string {
  const cell = (value: string) => /[",\r\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
  return rows.map((row) => row.map(cell).join(",")).join("\r\n");
}

/** Split one Seller upload action into bounded, preview-valid request batches. */
export function buildSellerBulkCsvImportBatches(
  input: string,
  validRowNumbers: readonly number[],
  localImageSizes: ReadonlyMap<string, number>,
): SellerBulkCsvImportBatch[] {
  const rows = parseCsv(input.charCodeAt(0) === 0xfeff ? input.slice(1) : input);
  if (rows.length < 2) throw new Error("CSV_ROWS_REQUIRED");
  const headers = rows[0].map((header) => header.trim().toLowerCase());
  const imageColumnIndexes = SELLER_BULK_CSV_IMAGE_COLUMNS.flatMap((name) => {
    const index = headers.indexOf(name);
    return index < 0 ? [] : [index];
  });
  const allowedRows = new Set(validRowNumbers);
  const batches: SellerBulkCsvImportBatch[] = [];
  let current: string[][] = [];
  let sourceRowNumbers: number[] = [];
  let currentDriveCount = 0;
  let currentImageCount = 0;
  let currentLocalBytes = 0;
  let currentImageNames = new Set<string>();
  const flush = () => {
    if (!current.length) return;
    batches.push({ csv: serializeCsv([rows[0], ...current]), sourceRowNumbers, imageNames: [...currentImageNames], driveCount: currentDriveCount });
    current = [];
    sourceRowNumbers = [];
    currentDriveCount = 0;
    currentImageCount = 0;
    currentLocalBytes = 0;
    currentImageNames = new Set<string>();
  };

  for (const [index, values] of rows.slice(1).entries()) {
    const sourceRowNumber = index + 2;
    if (!allowedRows.has(sourceRowNumber)) continue;
    const driveIds = new Set<string>();
    const imageNames = new Set<string>();
    for (const column of imageColumnIndexes) {
      const value = (values[column] ?? "").trim();
      const driveId = sellerBulkCsvGoogleDriveFileId(value);
      if (driveId) driveIds.add(driveId);
      else if (localImageSizes.has(value.toLowerCase())) imageNames.add(value.toLowerCase());
    }
    const rowImageCount = driveIds.size + imageNames.size;
    const rowLocalBytes = [...imageNames].reduce((sum, name) => sum + (localImageSizes.get(name) ?? 0), 0);
    if (driveIds.size > SELLER_BULK_CSV_IMPORT_BATCH_MAX_DRIVE_IMAGES
      || rowImageCount > SELLER_BULK_CSV_IMPORT_BATCH_MAX_IMAGE_FILES
      || rowLocalBytes > SELLER_BULK_CSV_MAX_IMAGE_BYTES) {
      throw new Error("CSV_ROW_EXCEEDS_BATCH_LIMIT");
    }
    const exceedsBatch = current.length > 0 && (
      currentDriveCount + driveIds.size > SELLER_BULK_CSV_IMPORT_BATCH_MAX_DRIVE_IMAGES
      || currentImageCount + rowImageCount > SELLER_BULK_CSV_IMPORT_BATCH_MAX_IMAGE_FILES
      || currentLocalBytes + rowLocalBytes > SELLER_BULK_CSV_MAX_IMAGE_BYTES
    );
    if (exceedsBatch) flush();
    current.push(values);
    sourceRowNumbers.push(sourceRowNumber);
    currentDriveCount += driveIds.size;
    currentImageCount += rowImageCount;
    currentLocalBytes += rowLocalBytes;
    imageNames.forEach((name) => currentImageNames.add(name));
  }
  flush();
  return batches;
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
  const skuRows = new Map<string, number[]>();
  const uploadedImageOwners = new Map<string, number>();
  const usedUploadedImageNames = new Set<string>();
  const driveImageOwners = new Map<string, number>();
  for (const [index, values] of parsed.slice(1).entries()) {
    const rowNumber = index + 2;
    const data: Record<string, string> = {};
    headers.forEach((header, column) => { data[header] = (values[column] ?? "").trim(); });
    if (values.length !== headers.length) {
      issues.push({ rowNumber, field: "_row", message: `Jumlah kolom tidak sesuai header (ditemukan ${values.length}, seharusnya ${headers.length}).` });
      continue;
    }
    const skuKey = data.sku?.toLowerCase() ?? "";
    if (skuKey) skuRows.set(skuKey, [...(skuRows.get(skuKey) ?? []), rowNumber]);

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
    const rowDriveIds = new Set<string>();
    for (const field of SELLER_BULK_CSV_IMAGE_COLUMNS) {
      const value = data[field] ?? "";
      if (!value) continue;
      const key = sellerBulkCsvImageKey(value, storeId, mediaBaseUrl);
      if (key) imageRefs.push({ kind: "existing", value: key });
      else if (sellerBulkCsvGoogleDriveFileId(value)) {
        const id = sellerBulkCsvGoogleDriveFileId(value)!;
        if (rowDriveIds.has(id)) {
          issues.push({ rowNumber, field, message: "Tautan Google Drive yang sama tidak boleh dipetakan dua kali pada satu produk." });
          continue;
        }
        const ownerRow = driveImageOwners.get(id);
        if (ownerRow !== undefined && ownerRow !== rowNumber) {
          issues.push({ rowNumber, field, message: `Tautan Google Drive sudah dipetakan pada baris ${ownerRow}; setiap tautan harus dipakai untuk satu produk.` });
          continue;
        }
        driveImageOwners.set(id, rowNumber);
        rowDriveIds.add(id);
        imageRefs.push({ kind: "google-drive", value: id });
      }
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
      else issues.push({ rowNumber, field, message: "Isi dengan nama foto yang dipilih bersama CSV, URL Media EXGARASI milik toko ini, atau tautan unduh publik Google Drive. Tautan privat dan URL eksternal lain tidak didukung." });
    }
    if (imageRefs.length > 5) issues.push({ rowNumber, field: "image_1..image_5", message: "Maksimal lima foto per produk." });
    if (product && UUID.test(categoryId)) products.push({ rowNumber, categoryId, product, imageRefs });
  }
  for (const [, rowNumbers] of skuRows) {
    if (rowNumbers.length < 2) continue;
    for (const rowNumber of rowNumbers) {
      issues.push({ rowNumber, field: "sku", message: "SKU duplikat di dalam file CSV." });
    }
  }

  const validProducts: SellerBulkCsvProduct[] = [];
  let importedImageCount = 0;
  let importedDriveCount = 0;
  for (const product of products) {
    if (issues.some((issue) => issue.rowNumber === product.rowNumber)) continue;
    const rowDriveCount = product.imageRefs.filter((reference) => reference.kind === "google-drive").length;
    const rowDownloadCount = product.imageRefs.filter((reference) => reference.kind === "google-drive" || reference.kind === "upload").length;
    if (importedDriveCount + rowDriveCount > SELLER_BULK_CSV_MAX_DRIVE_IMAGES) {
      issues.push({ rowNumber: product.rowNumber, field: "images", message: `Maksimal ${SELLER_BULK_CSV_MAX_DRIVE_IMAGES} tautan Google Drive per proses upload. Simpan sisa baris pada file CSV terpisah.` });
      continue;
    }
    if (importedImageCount + rowDownloadCount > SELLER_BULK_CSV_MAX_IMAGE_FILES) {
      issues.push({ rowNumber: product.rowNumber, field: "images", message: `Maksimal ${SELLER_BULK_CSV_MAX_IMAGE_FILES} foto lokal dan Google Drive per proses upload. Simpan sisa baris pada file CSV terpisah.` });
      continue;
    }
    importedDriveCount += rowDriveCount;
    importedImageCount += rowDownloadCount;
    validProducts.push(product);
  }

  return issues.length ? { ok: false, issues, products: validProducts } : { ok: true, issues: [], products: validProducts };
}

