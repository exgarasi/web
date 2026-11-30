import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const type = new URL(request.url).searchParams.get("type") || "cars";
  if (!["cars", "motorcycles", "commercial", "bicycles", "scooters"].includes(type)) {
    return NextResponse.json({ error: "Jenis kendaraan tidak valid." }, { status: 400 });
  }
  try {
    const brands = await withAuthenticatedDb((tx) => tx\`
      select b.id, b.name, b.slug, b.country_code
      from public.brands b
      join public.brand_catalog_scopes s on s.brand_id = b.id and s.scope = 'vehicle'
      join public.brand_vehicle_types t on t.brand_id = b.id and t.vehicle_type = \${type}
      order by b.name
    \`);
    return NextResponse.json({ brands });
  } catch {
    return NextResponse.json({ error: "Master brand kendaraan belum tersedia." }, { status: 503 });
  }
}
