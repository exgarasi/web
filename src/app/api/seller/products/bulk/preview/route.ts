import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { readMultipartFormDataWithinLimit } from "@/lib/request-form-data";
import { isAllowedSellerBulkCsvStoreAccess, sellerBulkCsvGoogleDriveFileId, sellerBulkCsvImageKey, SELLER_BULK_CSV_MAX_DRIVE_IMAGES, SELLER_BULK_CSV_MAX_IMAGE_BYTES, SELLER_BULK_CSV_MAX_IMAGE_FILES, SELLER_BULK_CSV_MAX_ROWS, validateSellerBulkCsvImageFiles } from "@/lib/seller-bulk-csv-import";
import { parseSellerCatalogProduct, validateSellerCatalogProduct } from "@/lib/seller-catalog-product";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_ROWS = SELLER_BULK_CSV_MAX_ROWS;
const REQUIRED = ["title", "category_id", "sku", "condition", "price", "currency", "stock"] as const;
const IMAGE_COLUMNS = ["image_1", "image_2", "image_3", "image_4", "image_5"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALLOWED_COLUMNS = new Set([
  "title", "description", "details", "category_id", "category", "sku", "brand", "series",
  "model", "year", "condition", "price", "currency", "stock", ...IMAGE_COLUMNS,
]);

type CsvRow = Record<string, string>;
type Issue = { field: string; message: string };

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

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') { quoted = false; closedQuote = true; }
      else cell += char;
      continue;
    }

    if (closedQuote) {
      if (char === ",") { row.push(cell); cell = ""; closedQuote = false; }
      else if (char === "\n") pushRow();
      else if (char === "\r" && input[i + 1] === "\n") { i++; pushRow(); }
      else if (char !== " " && char !== "\t") throw new Error("Format CSV tidak valid setelah tanda kutip.");
      continue;
    }

    if (char === '"' && cell.length === 0) quoted = true;
    else if (char === '"') throw new Error("Format CSV memiliki tanda kutip yang tidak valid.");
    else if (char === ",") { row.push(cell); cell = ""; }
    else if (char === "\n") pushRow();
    else if (char === "\r" && input[i + 1] === "\n") { i++; pushRow(); }
    else cell += char;
  }

  if (quoted) throw new Error("CSV memiliki tanda kutip yang tidak ditutup.");
  if (cell.length || row.length || closedQuote) pushRow();
  return rows;
}

export async function POST(request: Request) {
  try {
    const form = await readMultipartFormDataWithinLimit(request, MAX_FILE_BYTES + SELLER_BULK_CSV_MAX_IMAGE_BYTES + 512 * 1024);
    const file = form.get("file");
    const storeId = String(form.get("storeId") ?? "");
    if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".csv"))
      return NextResponse.json({ error: "Pilih file CSV." }, { status: 400 });
    if (file.size < 1 || file.size > MAX_FILE_BYTES)
      return NextResponse.json({ error: "Ukuran CSV maksimal 2 MB." }, { status: 413 });
    if (!/^[0-9a-f-]{36}$/i.test(storeId))
      return NextResponse.json({ error: "Toko tidak valid." }, { status: 400 });

    const storeAccess = await withAuthenticatedDb(async (tx, appUserId) => tx`
      select s.id,s.status,sm.member_role,(s.owner_user_id=${appUserId}::uuid) as is_owner
      from public.stores s
      left join public.store_members sm on sm.store_id=s.id and sm.user_id=${appUserId}::uuid
      where s.id=${storeId}::uuid and (s.owner_user_id=${appUserId}::uuid or sm.user_id is not null)
      limit 1
    `);
    if (!storeAccess[0]) throw new Error("FORBIDDEN");
    if (storeAccess[0].status !== "active") throw new Error("STORE_NOT_ACTIVE");
    if (!isAllowedSellerBulkCsvStoreAccess({ status: storeAccess[0].status, isOwner: storeAccess[0].is_owner, memberRole: storeAccess[0].member_role })) throw new Error("FORBIDDEN");

    const imageFiles = form.getAll("images").filter((item): item is File => item instanceof File);
    const imageValidation = await validateSellerBulkCsvImageFiles(imageFiles);
    if (imageValidation.issues.length) {
      return NextResponse.json({ error: "Periksa file foto yang dipilih.", issues: imageValidation.issues }, { status: 422 });
    }

    const text = (await file.text()).replace(/^\uFEFF/, "");
    const parsed = parseCsv(text);
    if (parsed.length < 2) return NextResponse.json({ error: "CSV belum berisi baris produk." }, { status: 400 });
    if (parsed.length - 1 > MAX_ROWS) return NextResponse.json({ error: `Maksimal ${MAX_ROWS} produk per impor.` }, { status: 400 });

    const headers = parsed[0].map((h) => h.trim().toLowerCase());
    if (new Set(headers).size !== headers.length)
      return NextResponse.json({ error: "Nama kolom CSV tidak boleh duplikat." }, { status: 400 });
    const unknown = headers.filter((h) => !ALLOWED_COLUMNS.has(h));
    const missing = REQUIRED.filter((h) => !headers.includes(h));
    if (unknown.length || missing.length)
      return NextResponse.json({ error: "Header CSV tidak sesuai template.", unknownColumns: unknown, missingColumns: missing }, { status: 400 });

    const rawRows = parsed.slice(1);
    const rows: Array<{ rowNumber: number; data: CsvRow; issues: Issue[] }> = rawRows.map((values, index) => {
      const data: CsvRow = {};
      headers.forEach((header, i) => { data[header] = (values[i] ?? "").trim(); });
      const issues: Issue[] = [];
      if (values.length !== headers.length) {
        issues.push({ field: "_row", message: `Jumlah kolom pada baris ini tidak sesuai header (ditemukan ${values.length}, seharusnya ${headers.length}).` });
      }
      for (const field of REQUIRED) if (!data[field]) issues.push({ field, message: "Wajib diisi." });
      if (data.condition && !["new", "used", "refurbished"].includes(data.condition.toLowerCase()))
        issues.push({ field: "condition", message: "Gunakan new, used, atau refurbished." });
      if (data.currency && !["IDR", "USD"].includes(data.currency.toUpperCase()))
        issues.push({ field: "currency", message: "Gunakan IDR atau USD." });
      if (data.price && (!/^\d+$/.test(data.price) || Number(data.price) < 1 || !Number.isSafeInteger(Number(data.price))))
        issues.push({ field: "price", message: "Harga harus bilangan bulat positif." });
      if (data.stock && (!/^\d+$/.test(data.stock) || !Number.isSafeInteger(Number(data.stock))))
        issues.push({ field: "stock", message: "Stok harus bilangan bulat nol atau lebih." });
      for (const field of IMAGE_COLUMNS) {
        const value = data[field];
        if (!value || sellerBulkCsvImageKey(value, storeId, process.env.R2_PUBLIC_BASE_URL ?? "https://media.exgarasi.id")) continue;
        if (imageValidation.filesByName.has(value.toLowerCase())) continue;
        if (!sellerBulkCsvGoogleDriveFileId(value)) issues.push({ field, message: "Isi dengan nama file foto yang dipilih bersama CSV, URL Media EXGARASI milik toko ini, atau tautan unduh publik Google Drive. Tautan privat dan URL eksternal lain tidak didukung." });
      }
      if (data.title && data.title.length > 180) issues.push({ field: "title", message: "Judul maksimal 180 karakter." });
      if (data.description && data.description.length > 5000) issues.push({ field: "description", message: "Deskripsi maksimal 5.000 karakter." });
      if (data.sku && data.sku.length > 100) issues.push({ field: "sku", message: "SKU maksimal 100 karakter." });
      const productInput = {
        storeId,
        title: data.title ?? "",
        description: data.description ?? "",
        details: data.details ?? "",
        category: data.category_id ?? "",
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
      if (!product) issues.push(...validateSellerCatalogProduct(productInput));
      return { rowNumber: index + 2, data, issues };
    });

    const uploadedImageOwners = new Map<string, number>();
    const driveImageOwners = new Map<string, number>();
    const usedImageNames = new Set<string>();
    for (const row of rows) {
      const rowImageNames = new Set<string>();
      const rowDriveIds = new Set<string>();
      for (const field of IMAGE_COLUMNS) {
        const rawValue = row.data[field];
        const value = rawValue?.toLowerCase();
        if (!value || sellerBulkCsvImageKey(rawValue, storeId, process.env.R2_PUBLIC_BASE_URL ?? "https://media.exgarasi.id")) continue;
        if (!imageValidation.filesByName.has(value)) {
          const driveId = sellerBulkCsvGoogleDriveFileId(rawValue);
          if (!driveId) continue;
          if (rowDriveIds.has(driveId)) {
            row.issues.push({ field, message: "Tautan Google Drive yang sama tidak boleh dipetakan dua kali pada satu produk." });
            continue;
          }
          const driveOwnerRow = driveImageOwners.get(driveId);
          if (driveOwnerRow !== undefined) {
            row.issues.push({ field, message: `Tautan Google Drive sudah dipetakan pada baris ${driveOwnerRow}; setiap tautan harus dipakai untuk satu produk.` });
            continue;
          }
          rowDriveIds.add(driveId);
          driveImageOwners.set(driveId, row.rowNumber);
          continue;
        }
        if (rowImageNames.has(value)) {
          row.issues.push({ field, message: "Foto yang sama tidak boleh dipetakan dua kali pada satu produk." });
          continue;
        }
        const ownerRow = uploadedImageOwners.get(value);
        if (ownerRow !== undefined && ownerRow !== row.rowNumber) {
          row.issues.push({ field, message: `File foto sudah dipetakan pada baris ${ownerRow}; setiap file unggahan harus dipakai oleh satu produk.` });
          continue;
        }
        rowImageNames.add(value);
        usedImageNames.add(value);
        uploadedImageOwners.set(value, row.rowNumber);
      }
    }
    const unusedImages = [...imageValidation.filesByName.keys()].filter((name) => !usedImageNames.has(name));

    const skuRows = new Map<string, number[]>();
    for (const row of rows) {
      const sku = row.data.sku?.toLowerCase();
      if (sku) skuRows.set(sku, [...(skuRows.get(sku) ?? []), row.rowNumber]);
    }
    for (const [sku, numbers] of skuRows) if (numbers.length > 1)
      for (const row of rows.filter((r) => r.data.sku?.toLowerCase() === sku))
        row.issues.push({ field: "sku", message: "SKU duplikat di dalam file CSV." });

    let acceptedPhotoCount = 0;
    let acceptedDriveCount = 0;
    for (const row of rows) {
      if (row.issues.length > 0) continue;
      const driveIds = new Set<string>();
      const localNames = new Set<string>();
      for (const field of IMAGE_COLUMNS) {
        const value = row.data[field] ?? "";
        if (!value || sellerBulkCsvImageKey(value, storeId, process.env.R2_PUBLIC_BASE_URL ?? "https://media.exgarasi.id")) continue;
        const driveId = sellerBulkCsvGoogleDriveFileId(value);
        if (driveId) driveIds.add(driveId);
        else if (imageValidation.filesByName.has(value.toLowerCase())) localNames.add(value.toLowerCase());
      }
      if (acceptedDriveCount + driveIds.size > SELLER_BULK_CSV_MAX_DRIVE_IMAGES) {
        row.issues.push({ field: "images", message: `Maksimal ${SELLER_BULK_CSV_MAX_DRIVE_IMAGES} tautan Google Drive per proses upload. Simpan sisa baris pada file CSV terpisah.` });
        continue;
      }
      if (acceptedPhotoCount + driveIds.size + localNames.size > SELLER_BULK_CSV_MAX_IMAGE_FILES) {
        row.issues.push({ field: "images", message: `Maksimal ${SELLER_BULK_CSV_MAX_IMAGE_FILES} foto lokal dan Google Drive per proses upload. Simpan sisa baris pada file CSV terpisah.` });
        continue;
      }
      acceptedDriveCount += driveIds.size;
      acceptedPhotoCount += driveIds.size + localNames.size;
    }
    const result = await withAuthenticatedDb(async (tx) => {
      const categoryIds = [...new Set(rows.map((row) => row.data.category_id.toLowerCase()).filter((id) => UUID.test(id)))];
      const categories = await tx`
        select c.id, c.name, c.vertical, root.vertical as root_vertical,
          (select count(*)::int from public.categories matching
           left join public.categories matching_root on matching_root.id=matching.parent_id
           where matching.is_active and lower(matching.name)=lower(c.name) and (
             (matching.parent_id is null and matching.slug like 'catalog-%')
             or (matching.parent_id is not null and matching_root.parent_id is null and matching_root.is_active=true and matching_root.slug like 'catalog-%')
           )) as rpc_matches
        from public.categories c
        left join public.categories root on root.id=c.parent_id
        where c.id=any(${categoryIds}::uuid[]) and c.is_active and c.vertical='automotive' and (
          (c.parent_id is null and c.slug like 'catalog-%')
          or (c.parent_id is not null and root.parent_id is null and root.is_active=true and root.vertical='automotive' and root.slug like 'catalog-%')
        )
      `;
      const categoryById = new Map(categories.map((category) => [String(category.id).toLowerCase(), {
        name: String(category.name), rpcMatches: Number(category.rpc_matches),
      }]));
      const brands = await tx`select name from public.brands`;
      const brandNames = new Set(brands.map((b) => String(b.name).trim().toLowerCase()));
      const existing = await tx`select id, seller_sku from public.listings where store_id=${storeId}::uuid`;
      const existingSkus = new Map(existing.map((r) => [String(r.seller_sku).toLowerCase(), String(r.id)]));

      for (const row of rows) {
        const d = row.data;
        const category = categoryById.get(d.category_id.toLowerCase());
        if (!category)
          row.issues.push({ field: "category_id", message: "ID kategori tidak ditemukan atau tidak termasuk kategori Buyer automotive yang aktif." });
        else if (category.rpcMatches !== 1)
          row.issues.push({ field: "category_id", message: "Kategori memiliki nama ambigu pada RPC katalog. Hubungi Admin untuk menuntaskan duplikasi kategori." });
        else if (d.category && d.category.toLowerCase() !== category.name.toLowerCase())
          row.issues.push({ field: "category", message: "Nama kategori tidak sesuai dengan category_id." });
        else d.category = category.name;
        if (d.brand && !brandNames.has(d.brand.toLowerCase()))
          row.issues.push({ field: "brand", message: "Merek belum terdaftar di katalog EXGARASI." });
        if (d.sku && existingSkus.has(d.sku.toLowerCase()))
          row.issues.push({ field: "sku", message: "SKU sudah digunakan di toko ini." });
      }
      return { storeStatus: String(storeAccess[0].status) };
    });

    const validCount = rows.filter((r) => r.issues.length === 0).length;
    return NextResponse.json({
      store: result,
      summary: { total: rows.length, valid: validCount, invalid: rows.length - validCount },
      rows: rows.map((r) => ({ rowNumber: r.rowNumber, data: r.data, issues: r.issues })),
      warnings: unusedImages.length ? [`${unusedImages.length} foto yang dipilih tidak dipetakan ke baris valid dan tidak akan diunggah.`] : [],
      note: "Tahap ini memeriksa format tautan saja. Foto Google Drive harus dapat diunduh siapa saja dengan link; akses publik dan isi gambar diverifikasi saat impor. Belum ada produk atau foto yang disimpan.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Validasi CSV gagal.";
    if (message === "REQUEST_BODY_TOO_LARGE") return NextResponse.json({ error: "Ukuran permintaan terlalu besar. CSV maksimal 2 MB." }, { status: 413 });
    if (message === "INVALID_MULTIPART_REQUEST") return NextResponse.json({ error: "Formulir CSV tidak valid." }, { status: 400 });
    const status = message === "UNAUTHENTICATED" ? 401 : message === "FORBIDDEN" ? 403 : message === "STORE_NOT_ACTIVE" ? 409 : 500;
    return NextResponse.json({ error: status === 500 ? "Terjadi kesalahan saat memvalidasi CSV." : message }, { status });
  }
}


