import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { publicErrorMessage } from "@/lib/public-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const vehicleTypes = {
  cars: "mobil",
  motorcycles: "motor",
  bicycles: "sepeda",
  scooters: "skuter",
} as const;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Data listing tidak valid." }, { status: 400 });

  const storeId = typeof body.storeId === "string" ? body.storeId.trim() : "";
  const productType = typeof body.productType === "string" ? body.productType : "";
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim().slice(0, 5000) : "";
  const condition = typeof body.condition === "string" ? body.condition : "";
  const currency = typeof body.currency === "string" ? body.currency : "IDR";
  const priceAmount = Number(body.priceAmount);
  const stock = Number(body.stock);
  const year = Number(body.year);
  const mileage = Number(body.mileageKm);
  const engineCapacity = body.engineCapacityCc === "" || body.engineCapacityCc == null ? null : Number(body.engineCapacityCc);
  const brandId = typeof body.brandId === "string" ? body.brandId.trim() : "";
  const model = typeof body.model === "string" ? body.model.trim().slice(0, 100) : "";
  const variant = typeof body.variant === "string" ? body.variant.trim().slice(0, 100) : "";
  const transmission = typeof body.transmission === "string" ? body.transmission : "";
  const fuelType = typeof body.fuelType === "string" ? body.fuelType : "";
  const bodyType = typeof body.bodyType === "string" ? body.bodyType : "";
  const locationCity = typeof body.locationCity === "string" ? body.locationCity.trim().slice(0, 100) : "";
  const documentStatus = typeof body.documentStatus === "string" ? body.documentStatus : "";
  const negotiable = body.negotiable === true;

  if (!uuid.test(storeId) || !(productType in vehicleTypes)) {
    return NextResponse.json({ error: "Toko atau kategori kendaraan tidak valid." }, { status: 400 });
  }
  if (title.length < 5 || title.length > 160 || !brandId || !model) {
    return NextResponse.json({ error: "Judul, merek, dan model wajib diisi." }, { status: 400 });
  }
  if (!["new", "used", "refurbished"].includes(condition)
    || !["IDR", "USD"].includes(currency)
    || !Number.isSafeInteger(priceAmount) || priceAmount <= 0
    || !Number.isInteger(stock) || stock < 1 || stock > 100000
    || !Number.isInteger(year) || year < 1900 || year > new Date().getFullYear() + 1
    || !Number.isFinite(mileage) || mileage < 0
    || (engineCapacity !== null && (!Number.isFinite(engineCapacity) || engineCapacity < 0))
    || !["manual", "automatic", "cvt", "semi_automatic", "other"].includes(transmission)
    || !["gasoline", "diesel", "electric", "hybrid", "other"].includes(fuelType)
    || !["sedan", "hatchback", "suv", "mpv", "pickup", "coupe", "sport", "underbone", "scooter", "naked", "touring", "other"].includes(bodyType)
    || !locationCity
    || !["complete", "incomplete", "unknown"].includes(documentStatus)) {
    return NextResponse.json({ error: "Periksa kembali harga, stok, tahun, kilometer, dan spesifikasi kendaraan." }, { status: 400 });
  }

  const attributes = {
    make, model, year, variant, mileage_km: mileage,
    transmission, fuel_type: fuelType, engine_capacity_cc: engineCapacity,
    body_type: bodyType, location_city: locationCity,
    document_status: documentStatus, negotiable,
  };

  try {
    const rows = await withAuthenticatedDb(async (tx) => {
      const brandRows = await tx\`select b.name from public.brands b
        join public.brand_catalog_scopes s on s.brand_id = b.id and s.scope = 'vehicle'
        join public.brand_vehicle_types t on t.brand_id = b.id and t.vehicle_type = \${productType}
        where b.id = \${brandId}::uuid limit 1\`;
      if (!brandRows.length) throw new Error("INVALID_VEHICLE_BRAND");
      const vehicleMake = String(brandRows[0].name);
      return tx\`
      select public.create_seller_vehicle_listing(
        \${storeId}::uuid, \${productType}, \${vehicleTypes[productType as keyof typeof vehicleTypes]},
        \${title}, \${description}, \${condition}, \${priceAmount}::bigint,
        \${currency}, \${stock}, \${JSON.stringify({...attributes, make: vehicleMake, brand_id: brandId})}::jsonb
      ) as listing_id
    \`;
    });
    return NextResponse.json({ listingId: rows[0]?.listing_id, status: "draft", moderationStatus: "pending" }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal menyimpan listing.";
    const status = message === "UNAUTHENTICATED" ? 401
      : ["SELLER_ROLE_REQUIRED", "ACTIVE_STORE_ACCESS_REQUIRED"].includes(message) ? 403
      : ["CATEGORY_NOT_FOUND", "INVALID_VEHICLE_TYPE", "INVALID_CONDITION", "INVALID_PRICE_OR_STOCK", "INVALID_TITLE", "INVALID_ATTRIBUTES", "INVALID_VEHICLE_BRAND"].includes(message) ? 400
      : 500;
    return NextResponse.json({ error: publicErrorMessage(error, "Gagal menyimpan listing.", {
      UNAUTHENTICATED: "Silakan masuk terlebih dahulu.",
      SELLER_ROLE_REQUIRED: "Akun ini belum memiliki akses seller.",
      ACTIVE_STORE_ACCESS_REQUIRED: "Toko aktif yang Anda kelola tidak ditemukan.",
      CATEGORY_NOT_FOUND: "Kategori tidak ditemukan.",
      INVALID_VEHICLE_TYPE: "Jenis kendaraan tidak valid.",
      INVALID_CONDITION: "Kondisi kendaraan tidak valid.",
      INVALID_PRICE_OR_STOCK: "Harga atau stok tidak valid.",
      INVALID_TITLE: "Judul listing tidak valid.",
      INVALID_ATTRIBUTES: "Spesifikasi kendaraan tidak valid.",
      INVALID_VEHICLE_BRAND: "Brand tidak terdaftar untuk jenis kendaraan yang dipilih.",
    }) }, { status });
  }
}
