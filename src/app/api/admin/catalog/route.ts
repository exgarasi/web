import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { getAdminAccess } from "@/lib/admin-permissions";
import { publicErrorMessage } from "@/lib/public-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SKU = /^EXGM-H[0-9][A-Z]$/;

export async function POST(request: Request) {
  const access = await getAdminAccess("catalog.write");
  if (!access || !["admin", "super_admin"].includes(access.activeRole)) {
    return NextResponse.json({ error: "Akses tambah produk hanya untuk Admin dan Super Admin." }, { status: 403 });
  }

  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Data produk tidak valid." }, { status: 400 });

  const sku = typeof body.sku === "string" ? body.sku.trim().toUpperCase() : "";
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const categoryId = typeof body.categoryId === "string" ? body.categoryId : "";
  const brand = typeof body.brand === "string" ? body.brand.trim().slice(0, 80) : "";
  const condition = typeof body.condition === "string" ? body.condition : "new";
  const currency = typeof body.currency === "string" ? body.currency : "IDR";
  const price = Number(body.price);
  const stock = Number(body.stock);
  const scale = typeof body.scale === "string" ? body.scale.trim().slice(0, 30) : "";
  const series = typeof body.series === "string" ? body.series.trim().slice(0, 100) : "";
  const modelYear = body.modelYear === "" || body.modelYear == null ? null : Number(body.modelYear);
  const color = typeof body.color === "string" ? body.color.trim().slice(0, 80) : "";
  const manufacturerCode = typeof body.manufacturerCode === "string" ? body.manufacturerCode.trim().slice(0, 80) : "";

  if (!SKU.test(sku)) return NextResponse.json({ error: "SKU harus mengikuti format EXGM-H0A sampai EXGM-H9Z." }, { status: 400 });
  if (title.length < 3 || title.length > 160 || description.length > 5000 || !UUID.test(categoryId)) {
    return NextResponse.json({ error: "Judul, kategori, atau deskripsi produk tidak valid." }, { status: 400 });
  }
  if (!["new", "used", "refurbished"].includes(condition)
    || !["IDR", "USD"].includes(currency)
    || !Number.isSafeInteger(price) || price <= 0
    || !Number.isInteger(stock) || stock < 0 || stock > 100000
    || (modelYear !== null && (!Number.isInteger(modelYear) || modelYear < 1900 || modelYear > new Date().getFullYear() + 1))) {
    return NextResponse.json({ error: "Periksa tipe, kondisi, harga, stok, dan tahun produk." }, { status: 400 });
  }

  try {
    const listing = await withAuthenticatedDb(async (tx) => {
      const categoryRows = await tx`
        select case when c.parent_id is null then c.slug else root.slug end as root_slug
        from public.categories c
        left join public.categories root on root.id = c.parent_id
        where c.id = ${categoryId}::uuid and c.is_active = true
          and (
            (c.parent_id is null and c.slug like 'catalog-%')
            or (c.parent_id is not null and root.parent_id is null
              and root.is_active = true and root.slug like 'catalog-%')
          )
        limit 1
      `;
      if (!categoryRows.length) throw new Error("CATEGORY_NOT_FOUND");
      const rootSlug = String(categoryRows[0].root_slug);
      const productTypeByRoot: Record<string, string> = {
        "catalog-diecast": "diecast",
        "catalog-spare-parts": "parts",
        "catalog-aksesori-otomotif": "accessory",
        "catalog-apparel-lifestyle": "lifestyle",
      };
      const productType = productTypeByRoot[rootSlug] ?? "other";
      const attributes = productType === "diecast"
        ? { scale, series, model_year: modelYear, color, manufacturer_code: manufacturerCode }
        : {};
      const rows = await tx`
        select * from public.app_admin_create_official_listing(
          ${sku}, ${title}, ${description}, ${categoryId}::uuid,
          ${brand}, ${productType}, ${condition}, ${price}::bigint,
          ${currency}, ${stock}, ${JSON.stringify(attributes)}::jsonb
        )
      `;
      return rows[0];
    });
    return NextResponse.json({ listing, status: "draft" }, { status: 201 });
  } catch (error) {
    const messages: Record<string, string> = {
      UNAUTHENTICATED: "Sesi akun berakhir. Silakan masuk kembali.",
      FORBIDDEN: "Akses tambah produk tidak diizinkan.",
      INVALID_SKU: "SKU harus mengikuti format EXGM-H0A sampai EXGM-H9Z.",
      INVALID_TITLE: "Judul produk harus berisi 3–160 karakter.",
      INVALID_DESCRIPTION: "Deskripsi maksimal 5.000 karakter.",
      INVALID_PRICE_STOCK_OR_CONDITION: "Harga, stok, mata uang, atau kondisi tidak valid.",
      INVALID_PRODUCT_TYPE: "Jenis produk tidak valid.",
      INVALID_ATTRIBUTES: "Spesifikasi produk tidak valid.",
      CATEGORY_NOT_FOUND: "Kategori tidak ditemukan atau tidak aktif.",
      SKU_ALREADY_USED: "SKU tersebut sudah digunakan.",
      OFFICIAL_STORE_NOT_READY: "Toko resmi EXGARASI belum siap.",
      INVALID_BRAND: "Nama merek tidak valid.",
    };
    const message = error instanceof Error ? error.message : "";
    const status = message === "UNAUTHENTICATED" ? 401
      : message === "FORBIDDEN" ? 403
      : ["SKU_ALREADY_USED"].includes(message) ? 409
      : Object.hasOwn(messages, message) ? 400 : 500;
    return NextResponse.json({ error: publicErrorMessage(error, "Gagal membuat produk.", messages) }, { status });
  }
}
