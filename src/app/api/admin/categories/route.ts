import { NextResponse } from "next/server";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function canManage(role: string) {
  return role === "admin" || role === "super_admin";
}

function slugify(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100);
}

export async function GET() {
  const access = await getAdminAccess("catalog.read");
  if (!access) return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  try {
    const rows = await withAuthenticatedDb((tx) => tx`
      select c.id, c.parent_id, c.name, c.slug, c.vertical, c.sort_order, c.is_active,
        (select count(*)::int from public.products p where p.category_id = c.id) as product_count
      from public.categories c
      order by c.parent_id nulls first, c.sort_order, c.name
    `);
    return NextResponse.json({ categories: rows });
  } catch {
    return NextResponse.json({ error: "Kategori tidak dapat dimuat." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const access = await getAdminAccess("catalog.write");
  if (!access || !canManage(access.activeRole)) return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Data kategori tidak valid." }, { status: 400 });
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const slug = typeof body.slug === "string" && body.slug.trim() ? slugify(body.slug) : slugify(name);
  const parentId = body.parentId === null || body.parentId === "" ? null : typeof body.parentId === "string" ? body.parentId : "invalid";
  const sortOrder = body.sortOrder === undefined ? 0 : Number(body.sortOrder);
  if (name.length < 2 || name.length > 80 || !slugPattern.test(slug) || parentId === "invalid"
    || (parentId !== null && !uuid.test(parentId)) || !Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) {
    return NextResponse.json({ error: "Nama, slug, induk, atau urutan kategori tidak valid." }, { status: 400 });
  }
  try {
    const result = await withAuthenticatedDb(async (tx, userId) => {
      if (!parentId) throw new Error("MAIN_CATEGORY_FIXED");
      const parents = await tx`
        select id from public.categories
        where id = ${parentId}::uuid and parent_id is null and is_active = true
          and slug = any(array[
            'catalog-diecast','catalog-spare-parts','catalog-aksesori-otomotif',
            'catalog-rc-hobby','catalog-apparel-lifestyle','catalog-lainnya'
          ]::text[])
      `;
      if (!parents.length) throw new Error("INVALID_PARENT");
      const rows = await tx`
        insert into public.categories(parent_id, name, slug, vertical, sort_order, is_active)
        values (${parentId}::uuid, ${name}, ${slug}, 'automotive', ${sortOrder}, true)
        returning id, parent_id, name, slug, vertical, sort_order, is_active
      `;
      await tx`
        insert into public.audit_logs(actor_user_id, action, resource_type, resource_id, metadata)
        values (${userId}::uuid, 'catalog.category_created', 'category', ${rows[0].id}::uuid,
          jsonb_build_object('name', ${name}, 'slug', ${slug}, 'parent_id', ${parentId}))
      `;
      return rows[0];
    });
    return NextResponse.json({ category: result }, { status: 201 });
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
    const message = error instanceof Error ? error.message : "";
    if (message === "MAIN_CATEGORY_FIXED") return NextResponse.json({ error: "Enam kategori utama sudah ditetapkan. Tambahkan subkategori di bawah kategori utama." }, { status: 400 });
    if (message === "INVALID_PARENT") return NextResponse.json({ error: "Kategori induk harus salah satu dari enam kategori utama yang aktif." }, { status: 400 });
    if (code === "23505") return NextResponse.json({ error: "Slug kategori sudah digunakan." }, { status: 409 });
    return NextResponse.json({ error: "Kategori gagal dibuat." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const access = await getAdminAccess("catalog.write");
  if (!access || !canManage(access.activeRole)) return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || typeof body.id !== "string" || !uuid.test(body.id)) {
    return NextResponse.json({ error: "ID kategori tidak valid." }, { status: 400 });
  }
  const categoryId = body.id;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const slug = typeof body.slug === "string" ? slugify(body.slug) : "";
  const parentId = body.parentId === null || body.parentId === "" ? null : typeof body.parentId === "string" ? body.parentId : "invalid";
  const sortOrder = Number(body.sortOrder);
  const isActive = body.isActive;
  if (name.length < 2 || name.length > 80 || !slugPattern.test(slug) || parentId === "invalid"
    || (parentId !== null && (!uuid.test(parentId) || parentId === body.id))
    || !Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000 || typeof isActive !== "boolean") {
    return NextResponse.json({ error: "Data kategori tidak valid." }, { status: 400 });
  }
  try {
    const result = await withAuthenticatedDb(async (tx, userId) => {
      const current = await tx`
        select id, parent_id, name, slug, vertical, sort_order, is_active
        from public.categories where id = ${categoryId}::uuid for update
      `;
      if (!current.length) throw new Error("CATEGORY_NOT_FOUND");
      const before = current[0];
      if (before.parent_id === null) {
        const fixedRoot = [
          'catalog-diecast','catalog-spare-parts','catalog-aksesori-otomotif',
          'catalog-rc-hobby','catalog-apparel-lifestyle','catalog-lainnya'
        ].includes(String(before.slug));
        if (!fixedRoot || parentId !== null || name !== before.name || slug !== before.slug
          || sortOrder !== Number(before.sort_order)) throw new Error("MAIN_CATEGORY_FIXED");
      } else {
        if (!parentId) throw new Error("INVALID_PARENT");
        const parents = await tx`
          select id from public.categories
          where id = ${parentId}::uuid and parent_id is null and is_active = true
            and slug = any(array[
              'catalog-diecast','catalog-spare-parts','catalog-aksesori-otomotif',
              'catalog-rc-hobby','catalog-apparel-lifestyle','catalog-lainnya'
            ]::text[])
        `;
        if (!parents.length) throw new Error("INVALID_PARENT");
      }
      const rows = await tx`
        update public.categories
        set parent_id = ${parentId}::uuid, name = ${name}, slug = ${slug},
            sort_order = ${sortOrder}, is_active = ${isActive}
        where id = ${categoryId}::uuid
        returning id, parent_id, name, slug, vertical, sort_order, is_active
      `;
      await tx`
        insert into public.audit_logs(actor_user_id, action, resource_type, resource_id, metadata)
        values (${userId}::uuid, 'catalog.category_updated', 'category', ${categoryId}::uuid,
          jsonb_build_object('before', ${JSON.stringify(before)}::jsonb,
            'after', ${JSON.stringify(rows[0])}::jsonb))
      `;
      return rows[0];
    });
    return NextResponse.json({ category: result });
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
    const message = error instanceof Error ? error.message : "";
    if (message === "CATEGORY_NOT_FOUND") return NextResponse.json({ error: "Kategori tidak ditemukan." }, { status: 404 });
    if (message === "MAIN_CATEGORY_FIXED") return NextResponse.json({ error: "Kategori utama tidak dapat diubah atau dipindahkan. Hanya status aktif yang dapat diubah." }, { status: 400 });
    if (message === "INVALID_PARENT" || message === "PARENT_CANNOT_MOVE") return NextResponse.json({ error: "Kategori induk harus salah satu dari enam kategori utama." }, { status: 400 });
    if (code === "23505") return NextResponse.json({ error: "Slug kategori sudah digunakan." }, { status: 409 });
    return NextResponse.json({ error: "Kategori gagal diperbarui." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const access = await getAdminAccess("catalog.write");
  if (!access || !canManage(access.activeRole)) return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  const body = await request.json().catch(() => null) as { id?: unknown } | null;
  if (!body || typeof body.id !== "string" || !uuid.test(body.id)) {
    return NextResponse.json({ error: "ID kategori tidak valid." }, { status: 400 });
  }
  const categoryId = body.id;
  try {
    await withAuthenticatedDb(async (tx, userId) => {
      const rows = await tx`
        select id, parent_id, name, slug, vertical, sort_order, is_active
        from public.categories where id = ${categoryId}::uuid for update
      `;
      if (!rows.length) throw new Error("CATEGORY_NOT_FOUND");
      if (rows[0].parent_id === null) throw new Error("MAIN_CATEGORY_FIXED");
      const refs = await tx`
        select
          (select count(*)::int from public.products where category_id = ${categoryId}::uuid) as products,
          (select count(*)::int from public.categories where parent_id = ${categoryId}::uuid) as children,
          (select count(*)::int from public.commission_rules where category_id = ${categoryId}::uuid) as commission_rules
      `;
      if (Number(refs[0].products) > 0 || Number(refs[0].children) > 0
        || Number(refs[0].commission_rules) > 0) throw new Error("CATEGORY_IN_USE");
      await tx`delete from public.categories where id = ${categoryId}::uuid`;
      await tx`
        insert into public.audit_logs(actor_user_id, action, resource_type, resource_id, metadata)
        values (${userId}::uuid, 'catalog.category_deleted', 'category', ${categoryId}::uuid,
          jsonb_build_object('before', ${JSON.stringify(rows[0])}::jsonb))
      `;
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "CATEGORY_NOT_FOUND") return NextResponse.json({ error: "Kategori tidak ditemukan." }, { status: 404 });
    if (message === "CATEGORY_IN_USE") return NextResponse.json({ error: "Kategori masih digunakan oleh produk, subkategori, atau aturan komisi. Nonaktifkan kategori jika tidak digunakan lagi." }, { status: 409 });
    if (message === "MAIN_CATEGORY_FIXED") return NextResponse.json({ error: "Enam kategori utama tidak dapat dihapus." }, { status: 409 });
    return NextResponse.json({ error: "Kategori gagal dihapus." }, { status: 500 });
  }
}
