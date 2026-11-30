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

const IMAGE_FIELDS = ["image_1", "image_2", "image_3", "image_4", "image_5"] as const;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function isSafePublicHttpsUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password || !host) return false;
    if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return false;
    if (host.startsWith("[") || /^(\d{1,3}\.){3}\d{1,3}$/.test(host)) return false;
    if (/^(0x[0-9a-f]+|0[0-7]+)$/i.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

async function uploadImages(bucket: MediaBucket, storeId: string, data: CsvData) {
  const keys: string[] = [];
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
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength < 1 || bytes.byteLength > MAX_IMAGE_BYTES) throw new Error("IMAGE_TOO_LARGE");

      const key = `seller-media/${storeId}/${crypto.randomUUID()}.${extension}`;
      await bucket.put(key, bytes, { httpMetadata: { contentType: mime } });
      keys.push(key);
    }
    return keys;
  } catch (error) {
    if (keys.length) await bucket.delete(keys).catch(() => undefined);
    throw error;
  }
}

export async function POST(request: Request) {
  const uploadedKeys: string[] = [];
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

    const body = await request.json() as { storeId?: string; rows?: Row[] };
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
    for (const row of rows) {
      const data = row.data;
      const listingId = (data.listing_id ?? "").trim() || null;
      if (listingId && !/^[0-9a-f-]{36}$/i.test(listingId)) {
        results.push({ rowNumber: row.rowNumber, error: "ID listing tidak valid." });
        continue;
      }

      let imageKeys: string[] = [];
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
          const safeKey = new RegExp(`^seller-media/${storeId}/[a-f0-9-]+\\.(jpg|jpeg|png|webp)import { NextResponse } from "next/server";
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

const IMAGE_FIELDS = ["image_1", "image_2", "image_3", "image_4", "image_5"] as const;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function isSafePublicHttpsUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password || !host) return false;
    if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return false;
    if (host.startsWith("[") || /^(\d{1,3}\.){3}\d{1,3}$/.test(host)) return false;
    if (/^(0x[0-9a-f]+|0[0-7]+)$/i.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

async function uploadImages(bucket: MediaBucket, storeId: string, data: CsvData) {
  const keys: string[] = [];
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
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength < 1 || bytes.byteLength > MAX_IMAGE_BYTES) throw new Error("IMAGE_TOO_LARGE");

      const key = `seller-media/${storeId}/${crypto.randomUUID()}.${extension}`;
      await bucket.put(key, bytes, { httpMetadata: { contentType: mime } });
      keys.push(key);
    }
    return keys;
  } catch (error) {
    if (keys.length) await bucket.delete(keys).catch(() => undefined);
    throw error;
  }
}

export async function POST(request: Request) {
  const uploadedKeys: string[] = [];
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

    const body = await request.json() as { storeId?: string; rows?: Row[] };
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
    for (const row of rows) {
      const data = row.data;
      const listingId = (data.listing_id ?? "").trim() || null;
      if (listingId && !/^[0-9a-f-]{36}$/i.test(listingId)) {
        results.push({ rowNumber: row.rowNumber, error: "ID listing tidak valid." });
        continue;
      }

);
          if (previousImageKeys.some((key) => !safeKey.test(key))) {
            throw new Error("IMAGE_PRESERVATION_UNSUPPORTED");
          }
        }

        imageKeys = await uploadImages(bucket, storeId, data);
        uploadedKeys.push(...imageKeys);

        // The SQL upsert replaces listing_images. Keep the old gallery when
        // no new images were supplied; otherwise remove old objects only
        // after the database commit succeeds.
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
        if (imageKeys.length > 0 && previousImageKeys.length > 0) {
          await bucket.delete(previousImageKeys).catch(() => {
            console.error("[seller-csv] unable to delete replaced image objects", { count: previousImageKeys.length });
          });
        }
        results.push({ rowNumber: row.rowNumber, listingId: id });
      } catch (error) {
        if (imageKeys.length) {
          await bucket.delete(imageKeys).catch(() => undefined);
          for (const key of imageKeys) uploadedKeys.splice(uploadedKeys.indexOf(key), 1);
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
          INVALID_IMAGE_URL: "URL foto tidak aman atau tidak valid.",
          IMAGE_REDIRECT_NOT_ALLOWED: "URL foto mengalihkan ke alamat lain; gunakan URL gambar langsung.",
          IMAGE_FETCH_FAILED: "Foto tidak dapat diunduh.",
          UNSUPPORTED_IMAGE_TYPE: "Format foto harus JPG, PNG, atau WebP.",
          IMAGE_TOO_LARGE: "Ukuran setiap foto maksimal 5 MB.",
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
    if (bucket && uploadedKeys.length) await bucket.delete(uploadedKeys).catch(() => undefined);
    const message = error instanceof Error ? error.message : "Impor produk gagal.";
    const status = message === "UNAUTHENTICATED" ? 401
      : message === "FORBIDDEN" ? 403
      : message === "STORE_NOT_ACTIVE" ? 409 : 500;
    const publicMessage = status === 500 ? "Terjadi kesalahan saat menyimpan impor."
      : message === "UNAUTHENTICATED" ? "Sesi login berakhir. Silakan masuk kembali."
      : message === "FORBIDDEN" ? "Tidak memiliki akses ke toko ini."
      : message === "STORE_NOT_ACTIVE" ? "Toko harus berstatus aktif untuk menyimpan impor."
      : message;
    return NextResponse.json({ error: publicMessage }, { status });
  }
}
