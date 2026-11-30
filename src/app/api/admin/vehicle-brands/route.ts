import { NextResponse } from "next/server";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const allowed = ["cars", "motorcycles", "commercial", "bicycles", "scooters"];
const slugify = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100);
const isAdmin = (role: string) => role === "admin" || role === "super_admin";

export async function GET() {
  const access = await getAdminAccess("catalog.read");
  if (!access) return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  try {
    const brands = await withAuthenticatedDb((tx) => tx`
      select b.id, b.name, b.slug, b.country_code,
        coalesce(array_agg(distinct t.vehicle_type) filter (where t.vehicle_type is not null), '{}'::text[]) as vehicle_types
      from public.brands b
      join public.brand_catalog_scopes s on s.brand_id = b.id and s.scope = 'vehicle'
      left join public.brand_vehicle_types t on t.brand_id = b.id
      group by b.id, b.name, b.slug, b.country_code order by b.name
    `);
    return NextResponse.json({ brands });
  } catch {
    return NextResponse.json({ error: "Master brand belum tersedia. Migration 0046 belum diterapkan." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const access = await getAdminAccess("catalog.write");
  if (!access || !isAdmin(access.activeRole)) return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const slug = slugify(typeof body?.slug === "string" && body.slug.trim() ? body.slug : name);
  const country = typeof body?.countryCode === "string" ? body.countryCode.trim().toUpperCase() : "";
  const types = Array.isArray(body?.vehicleTypes) ? body.vehicleTypes.filter((v): v is string => typeof v === "string") : [];
  if (name.length < 2 || name.length > 100 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !/^[A-Z]{2}$/.test(country)
    || !types.length || types.some(type => !allowed.includes(type)) || new Set(types).size !== types.length) {
    return NextResponse.json({ error: "Nama, slug, kode negara, atau jenis kendaraan tidak valid." }, { status: 400 });
  }
  try {
    const brand = await withAuthenticatedDb(async (tx, userId) => {
      const existing = await tx`select id, name, slug, country_code from public.brands where slug = ${slug} for update`;
      let brandRow = existing[0];
      if (brandRow && String(brandRow.name).toLowerCase() !== name.toLowerCase()) throw new Error("SLUG_TAKEN");
      if (!brandRow) {
        const inserted = await tx`insert into public.brands(name, slug, country_code) values (${name}, ${slug}, ${country}) returning id, name, slug, country_code`;
        brandRow = inserted[0];
      }
      const id = brandRow.id;
      await tx`insert into public.brand_catalog_scopes(brand_id, scope) values (${id}::uuid, 'vehicle') on conflict do nothing`;
      for (const type of types) await tx`insert into public.brand_vehicle_types(brand_id, vehicle_type) values (${id}::uuid, ${type}) on conflict (brand_id, vehicle_type) do nothing`;
      await tx`insert into public.audit_logs(actor_user_id, action, resource_type, resource_id, metadata)
        values (${userId}::uuid, 'vehicle.brand_created', 'brand', ${id}::uuid, jsonb_build_object('vehicle_types', ${types}))`;
      return { ...brandRow, vehicle_types: types };
    });
    return NextResponse.json({ brand }, { status: 201 });
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
    return NextResponse.json({ error: error instanceof Error && error.message === "SLUG_TAKEN" || code === "23505" ? "Slug brand sudah digunakan oleh nama brand lain." : "Brand gagal disimpan. Pastikan migration 0046 telah diterapkan." }, { status: error instanceof Error && error.message === "SLUG_TAKEN" || code === "23505" ? 409 : 503 });
  }
}

export async function PATCH(request: Request) {
  const access = await getAdminAccess("catalog.write");
  if (!access || !isAdmin(access.activeRole)) return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const id = typeof body?.id === "string" ? body.id : "";
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const slug = slugify(typeof body?.slug === "string" ? body.slug : "");
  const country = typeof body?.countryCode === "string" ? body.countryCode.trim().toUpperCase() : "";
  const types = Array.isArray(body?.vehicleTypes) ? body.vehicleTypes.filter((v): v is string => typeof v === "string") : [];
  if (!/^[0-9a-f-]{36}$/i.test(id) || name.length < 2 || name.length > 100 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
    || !/^[A-Z]{2}$/.test(country) || !types.length || types.some(type => !allowed.includes(type)) || new Set(types).size !== types.length) {
    return NextResponse.json({ error: "Data brand tidak valid." }, { status: 400 });
  }
  try {
    const brand = await withAuthenticatedDb(async (tx, userId) => {
      const current = await tx`select b.id from public.brands b join public.brand_catalog_scopes s on s.brand_id = b.id and s.scope = 'vehicle' where b.id = ${id}::uuid for update`;
      if (!current.length) throw new Error("BRAND_NOT_FOUND");
      const rows = await tx`update public.brands set name = ${name}, slug = ${slug}, country_code = ${country} where id = ${id}::uuid returning id, name, slug, country_code`;
      await tx`delete from public.brand_vehicle_types where brand_id = ${id}::uuid`;
      for (const type of types) await tx`insert into public.brand_vehicle_types(brand_id, vehicle_type) values (${id}::uuid, ${type})`;
      await tx`insert into public.audit_logs(actor_user_id, action, resource_type, resource_id, metadata)
        values (${userId}::uuid, 'vehicle.brand_updated', 'brand', ${id}::uuid, jsonb_build_object('vehicle_types', ${types}))`;
      return { ...rows[0], vehicle_types: types };
    });
    return NextResponse.json({ brand });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
    return NextResponse.json({ error: message === "BRAND_NOT_FOUND" ? "Brand kendaraan tidak ditemukan." : code === "23505" ? "Slug brand sudah digunakan." : "Brand gagal diperbarui." }, { status: message === "BRAND_NOT_FOUND" ? 404 : code === "23505" ? 409 : 503 });
  }
}
