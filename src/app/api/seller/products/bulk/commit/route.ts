import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { withAuthenticatedDb } from "@/lib/db-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CsvData = Record<string, string>;
type Row = { rowNumber: number; data: CsvData; issues?: unknown[] };
type MediaBucket = {
  put(key: string, value: ArrayBuffer, options: { httpMetadata: { contentType: string } }): Promise<unknown>;
  delete(keys: string[]): Promise<unknown>;
};
type RuntimeEnv = { EXGARASI_MEDIA?: MediaBucket };

async function readBoundedJson(request: Request): Promise<unknown> {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_COMMIT_BODY_BYTES) throw new Error("REQUEST_TOO_LARGE");
  if (!request.body) throw new Error("INVALID_REQUEST_BODY");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_COMMIT_BODY_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new Error("REQUEST_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error("INVALID_REQUEST_BODY");
  }
}

const IMAGE_FIELDS = ["image_1", "image_2", "image_3", "image_4", "image_5"] as const;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_COMMIT_BODY_BYTES = 4 * 1024 * 1024;
const MAX_TOTAL_IMAGE_BYTES = 25 * 1024 * 1024;
const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function hasValidImageSignature(bytes: ArrayBuffer, mime: string) {
  const data = new Uint8Array(bytes);
  if (mime === "image/jpeg") return data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  if (mime === "image/png") return data.length >= 8
    && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47
    && data[4] === 0x0d && data[5] === 0x0a && data[6] === 0x1a && data[7] === 0x0a;
  if (mime === "image/webp") return data.length >= 12
    && String.fromCharCode(...data.slice(0, 4)) === "RIFF"
    && String.fromCharCode(...data.slice(8, 12)) === "WEBP";
  return false;
}

async function readBoundedImageBody(response: Response): Promise<ArrayBuffer> {
  if (!response.body) throw new Error("IMAGE_FETCH_FAILED");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_IMAGE_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new Error("IMAGE_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (total < 1) throw new Error("IMAGE_TOO_LARGE");
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes.buffer;
}

function isSafePublicHttpsUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password || !host) return false;
    if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return false;
    if (host.startsWith("[") || /^(\d{1,3}\.){3}\d{1,3}$/.test(host)) return false;
    if (/^(0x[0-9a-f]+|0[0-7]+)$/i.test(host)) return false;
    if (host.endsWith(".internal") || host.endsWith(".lan") || host.endsWith(".home") || host.endsWith(".test")) return false;
    const allowedHosts = (process.env.EXGARASI_ALLOWED_IMAGE_HOSTS ?? "")
      .split(",").map((entry) => entry.trim().toLowerCase()).filter(Boolean);
    return allowedHosts.some((allowed) => host === allowed || host.endsWith("." + allowed));
  } catch {
    return false;
  }
}

async function uploadImages(bucket: MediaBucket, storeId: string, data: CsvData, remainingImportBytes: number) {
  const keys: string[] = [];
  let uploadedBytes = 0;
  try {
    for (const field of IMAGE_FIELDS) {
      const source = (data[field] ?? "").trim();
      if (!source) continue;
      if (!isSafePublicHttpsUrl(source)) throw new Error("INVALID_IMAGE_URL");

      // Do not follow redirects: a public URL must not redirect the Worker to a private host.
      const response = await fetch(source, { redirect: "manual", signal: AbortSignal.timeout(12_000) });
      if (response.status >= 300 && response.status < 400) throw new Error("IMAGE_REDIRECT_NOT_ALLOWED");
      if (!response.ok) throw new Error("IMAGE_FETCH_FAILED");

      const mime = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
      const extension = MIME_EXT[mime];
      if (!extension) throw new Error("UNSUPPORTED_IMAGE_TYPE");

      const declaredLength = Number(response.headers.get("content-length") ?? 0);
      if (declaredLength > MAX_IMAGE_BYTES) throw new Error("IMAGE_TOO_LARGE");
      const bytes = await readBoundedImageBody(response);
      if (uploadedBytes + bytes.byteLength > remainingImportBytes) throw new Error("IMAGE_IMPORT_TOO_LARGE");
      if (!hasValidImageSignature(bytes, mime)) throw new Error("INVALID_IMAGE_CONTENT");

      const key = `seller-media/${storeId}/${crypto.randomUUID()}.${extension}`;
      await bucket.put(key, bytes, { httpMetadata: { contentType: mime } });
      keys.push(key);
      uploadedBytes += bytes.byteLength;
    }
    return { keys, bytes: uploadedBytes };
  } catch (error) {
    if (keys.length) await bucket.delete(keys).catch(() => undefined);
    throw error;
  }
}

export async function POST(request: Request) {
  let bucket: MediaBucket | undefined;
  try {
    const { env } = getCloudflareContext();
    bucket = (env as unknown as RuntimeEnv).EXGARASI_MEDIA;
    if (!bucket) {
      return NextResponse.json(
        { error: "Bucket media belum terhubung ke Worker. Impor belum diaktifkan." },
        { status: 503 },
      );
    }

    const body = await readBoundedJson(request) as { storeId?: string; rows?: Row[] };
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("INVALID_REQUEST_BODY");
    const storeId = body.storeId ?? "";
    const rows = body.rows ?? [];
    if (!/^[0-9a-f-]{36}$/i.test(storeId)) {
      return NextResponse.json({ error: "Toko tidak valid." }, { status: 400 });
    }
    if (!Array.isArray(rows) || rows.length < 1 || rows.length > 500) {
      return NextResponse.json({ error: "Impor harus berisi 1–500 baris." }, { status: 400 });
    }
    if (rows.some((row) => !row || typeof row.data !== "object" || !row.data || (row.issues?.length ?? 0) > 0)) {
      return NextResponse.json({ error: "Hanya baris yang lolos preview yang dapat disimpan." }, { status: 400 });
    }

    // Authenticate and authorize the seller's active store before any external
    // image fetch or R2 write. The SQL RPC repeats ownership checks at commit.
    await withAuthenticatedDb(async (tx, appUserId) => {
      const memberships = await tx`
        select s.id, s.status, sm.member_role
        from public.stores s
        left join public.store_members sm
          on sm.store_id = s.id and sm.user_id = ${appUserId}::uuid
        where s.id = ${storeId}::uuid
          and (s.owner_user_id = ${appUserId}::uuid or sm.user_id is not null)
        limit 1
      `;
      const store = memberships[0];
      if (!store) throw new Error("FORBIDDEN");
      if (store.status !== "active") throw new Error("STORE_NOT_ACTIVE");
      if (store.member_role && !["owner", "manager", "catalog"].includes(String(store.member_role))) {
        throw new Error("FORBIDDEN");
      }
    });

    const results: Array<{ rowNumber: number; listingId?: string; error?: string }> = [];
    let totalImageBytes = 0;
    for (const row of rows) {
      const data = row.data;
      const listingId = (data.listing_id ?? "").trim() || null;
      if (listingId && !/^[0-9a-f-]{36}$/i.test(listingId)) {
        results.push({ rowNumber: row.rowNumber, error: "ID listing tidak valid." });
        continue;
      }

      let imageKeys: string[] = [];
      let uploadedImageBytes = 0;
      let previousImageKeys: string[] = [];
      try {
        if (listingId) {
          const existingRows = await withAuthenticatedDb(async (tx) => tx`
            select l.id, li.object_key
            from public.listings l
            left join public.listing_images li on li.listing_id = l.id
            where l.id = ${listingId}::uuid and l.store_id = ${storeId}::uuid
            order by li.sort_order, li.created_at
          `);
          if (!existingRows.length) throw new Error("LISTING_NOT_FOUND");
          previousImageKeys = existingRows
            .filter((item) => item.object_key != null)
            .map((item) => String(item.object_key));
          const safeKey = new RegExp("^seller-media/" + storeId + "/[a-f0-9-]+\\.(jpg|jpeg|png|webp)$");
          if (previousImageKeys.some((key) => !safeKey.test(key))) {
            throw new Error("IMAGE_PRESERVATION_UNSUPPORTED");
          }
        }

        const uploadedImages = await uploadImages(bucket, storeId, data, MAX_TOTAL_IMAGE_BYTES - totalImageBytes);
        imageKeys = uploadedImages.keys;
        uploadedImageBytes = uploadedImages.bytes;

        // Preserve the current gallery if no new image URLs were supplied.
        // When replacing images, delete old R2 objects only after the SQL RPC
        // has committed the new listing_images rows successfully.
        const effectiveImageKeys = imageKeys.length > 0 ? imageKeys : previousImageKeys;
        const id = await withAuthenticatedDb(async (tx) => {
          const result = await tx`
            select public.seller_bulk_upsert_listing(
              ${storeId}::uuid,
              ${listingId}::uuid,
              ${JSON.stringify(data)}::jsonb,
              ${effectiveImageKeys}::text[]
            ) as listing_id
          `;
          return String(result[0].listing_id);
        });

        totalImageBytes += uploadedImageBytes;
        if (imageKeys.length > 0 && previousImageKeys.length > 0) {
          await bucket.delete(previousImageKeys).catch(() => {
            console.error("[seller-csv] unable to delete replaced image objects", { count: previousImageKeys.length });
          });
        }
        results.push({ rowNumber: row.rowNumber, listingId: id });
      } catch (error) {
        if (imageKeys.length) {
          await bucket.delete(imageKeys).catch(() => undefined);
        }
        const code = error instanceof Error ? error.message : "ROW_SAVE_FAILED";
        const messages: Record<string, string> = {
          UNAUTHENTICATED: "Sesi login berakhir.",
          FORBIDDEN: "Tidak memiliki akses ke toko atau listing ini.",
          DUPLICATE_SKU: "SKU sudah digunakan di toko ini.",
          CATEGORY_NOT_FOUND: "Kategori tidak ditemukan.",
          CATEGORY_AMBIGUOUS: "Nama kategori tidak unik. Hubungi Admin untuk memperbaiki nama kategori.",
          VEHICLE_CATEGORY_NOT_SUPPORTED: "Kategori kendaraan harus dibuat melalui alur listing kendaraan, bukan impor CSV produk umum.",
          VEHICLE_LISTING_NOT_SUPPORTED: "Listing kendaraan tidak dapat diubah melalui impor CSV produk umum.",
          CATEGORY_MAPPING_INVALID: "Pemetaan kategori belum siap. Hubungi Admin.",
          BRAND_NOT_FOUND: "Merek tidak ditemukan.",
          LISTING_NOT_FOUND: "Listing tidak ditemukan di toko ini.",
          INVALID_PRODUCT_DATA: "Data produk tidak valid.",
          INVALID_IMAGE_URL: "URL foto tidak aman, tidak valid, atau host belum disetujui Admin.",
          IMAGE_REDIRECT_NOT_ALLOWED: "URL foto mengalihkan ke alamat lain; gunakan URL gambar langsung.",
          IMAGE_FETCH_FAILED: "Foto tidak dapat diunduh.",
          UNSUPPORTED_IMAGE_TYPE: "Format foto harus JPG, PNG, atau WebP.",
          INVALID_IMAGE_CONTENT: "Isi file tidak sesuai dengan format gambar JPG, PNG, atau WebP.",
          IMAGE_TOO_LARGE: "Ukuran setiap foto maksimal 5 MB.",
          IMAGE_IMPORT_TOO_LARGE: "Total ukuran foto dalam satu impor maksimal 25 MB.",
          IMAGE_PRESERVATION_UNSUPPORTED: "Foto lama tidak dapat dipertahankan otomatis. Tambahkan ulang foto pada CSV atau minta bantuan Admin.",
        };
        results.push({ rowNumber: row.rowNumber, error: messages[code] ?? "Baris gagal disimpan." });
      }
    }

    return NextResponse.json({
      summary: {
        total: results.length,
        saved: results.filter((row) => row.listingId).length,
        failed: results.filter((row) => row.error).length,
      },
      rows: results,
      note: "Produk baru dibuat sebagai pending/draft. Perubahan listing lama masuk antrean review.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Impor produk gagal.";
    const status = message === "UNAUTHENTICATED" ? 401
      : message === "FORBIDDEN" ? 403
      : message === "STORE_NOT_ACTIVE" ? 409
      : message === "REQUEST_TOO_LARGE" ? 413
      : message === "INVALID_REQUEST_BODY" ? 400 : 500;
    const publicMessage = status === 413 ? "Ukuran data impor maksimal 4 MB."
      : message === "INVALID_REQUEST_BODY" ? "Format data impor tidak valid."
      : status === 500 ? "Terjadi kesalahan saat menyimpan impor."
      : message === "UNAUTHENTICATED" ? "Sesi login berakhir. Silakan masuk kembali."
      : message === "FORBIDDEN" ? "Tidak memiliki akses ke toko ini."
      : message === "STORE_NOT_ACTIVE" ? "Toko harus berstatus aktif untuk menyimpan impor."
      : message;
    return NextResponse.json({ error: publicMessage }, { status });
  }
}
