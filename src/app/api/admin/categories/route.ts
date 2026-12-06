import { NextResponse } from "next/server";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { getSafeAdminErrorDiagnostics } from "@/lib/admin-error-diagnostics";
import {
  parseCategoryCreateInput,
  parseCategoryUpdateInput,
  readBoundedJson,
} from "@/lib/admin-category-input";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const manageableRoot = (slug: unknown) => typeof slug === "string" && slug.startsWith("catalog-");
const canManage = (roles: string[]) => roles.some((role) => role === "admin" || role === "super_admin");

function statusForError(error: unknown): { status: number; message: string } {
  const code = typeof error === "object" && error !== null && "code" in error
    ? String((error as { code?: unknown }).code) : "";
  const message = error instanceof Error ? error.message : "";
  const known: Record<string, { status: number; message: string }> = {
    CATEGORY_NOT_FOUND: { status: 404, message: "Kategori tidak ditemukan." },
    INVALID_PARENT: { status: 400, message: "Kategori induk harus kategori utama katalog yang aktif." },
    LEGACY_CATEGORY_READ_ONLY: { status: 409, message: "Kategori legacy tidak dapat diubah dari pengelolaan kategori katalog." },
    ROOT_SLUG_IMMUTABLE: { status: 409, message: "Slug kategori tidak dapat diubah setelah dibuat." },
    ROOT_HAS_ACTIVE_CHILDREN: { status: 409, message: "Nonaktifkan subkategori aktif terlebih dahulu." },
    PARENT_INACTIVE: { status: 409, message: "Aktifkan kategori utama terlebih dahulu." },
  };
  if (known[message]) return known[message];
  if (code === "23505") return { status: 409, message: "Slug kategori sudah digunakan." };
  if (message === "UNAUTHENTICATED") return { status: 401, message: "Silakan masuk kembali." };
  return { status: 500, message: "Perubahan kategori gagal disimpan." };
}

export async function GET() {
  const access = await getAdminAccess("catalog.read");
  if (!access) return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  try {
    const categories = await withAuthenticatedDb((tx) => tx`
      select c.id, c.parent_id, c.name, c.slug, c.sort_order, c.is_active, c.vertical,
        (select count(*)::int from public.products p where p.category_id = c.id) as product_count
      from public.categories c
      order by c.parent_id nulls first, c.sort_order, c.name
    `);
    return NextResponse.json({ categories });
  } catch (error) {
    const { status, message } = statusForError(error);
    return NextResponse.json({ error: status === 401 ? message : "Kategori tidak dapat dimuat." }, { status });
  }
}

export async function POST(request: Request) {
  const access = await getAdminAccess("catalog.write");
  if (!access || !canManage(access.roles)) return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  const body = await readBoundedJson(request);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: body.status });
  const parsed = parseCategoryCreateInput(body.value);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const category = await withAuthenticatedDb(async (tx, userId) => {
      let vertical = "automotive";
      if (parsed.value.parentId) {
        const parents = await tx`
          select id, vertical from public.categories
          where id = ${parsed.value.parentId}::uuid and parent_id is null
            and slug like 'catalog-%' and is_active = true
          for update
        `;
        if (!parents.length) throw new Error("INVALID_PARENT");
        vertical = String(parents[0].vertical);
      }
      const rows = await tx`
        insert into public.categories(parent_id, name, slug, vertical, sort_order, is_active)
        values (${parsed.value.parentId}::uuid, ${parsed.value.name}, ${parsed.value.slug}, ${vertical}, ${parsed.value.sortOrder}, true)
        returning id, parent_id, name, slug, vertical, sort_order, is_active
      `;
      await tx`
        insert into public.audit_logs(actor_user_id, action, resource_type, resource_id, metadata)
        values (${userId}::uuid, 'admin.category.created', 'category', ${rows[0].id}::uuid,
          jsonb_build_object('after', jsonb_build_object(
            'name', ${rows[0].name}::text, 'slug', ${rows[0].slug}::text, 'parent_id', ${rows[0].parent_id}::uuid,
            'vertical', ${rows[0].vertical}::text, 'sort_order', ${rows[0].sort_order}::integer, 'is_active', ${rows[0].is_active}::boolean
          )))
      `;
      return rows[0];
    });
    return NextResponse.json({ category }, { status: 201 });
  } catch (error) {
    console.error(JSON.stringify(getSafeAdminErrorDiagnostics(error, "create")));
    const { status, message } = statusForError(error);
    return NextResponse.json({ error: message }, { status });
  }
}

export async function PATCH(request: Request) {
  const access = await getAdminAccess("catalog.write");
  if (!access || !canManage(access.roles)) return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  const body = await readBoundedJson(request);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: body.status });
  const parsed = parseCategoryUpdateInput(body.value);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const category = await withAuthenticatedDb(async (tx, userId) => {
      const currentRows = await tx`
        select id, parent_id, name, slug, vertical, sort_order, is_active
        from public.categories where id = ${parsed.value.id}::uuid for update
      `;
      if (!currentRows.length) throw new Error("CATEGORY_NOT_FOUND");
      const before = currentRows[0];
      if (!manageableRoot(before.slug) && before.parent_id === null) throw new Error("LEGACY_CATEGORY_READ_ONLY");
      if (parsed.value.slug !== before.slug) throw new Error("ROOT_SLUG_IMMUTABLE");
      if (before.parent_id !== null) {
        const currentParents = await tx`
          select slug from public.categories where id = ${before.parent_id}::uuid
        `;
        if (!currentParents.length || !manageableRoot(currentParents[0].slug)) throw new Error("LEGACY_CATEGORY_READ_ONLY");
      }

      let parentId: string | null = null;
      if (before.parent_id === null) {
        if (parsed.value.parentId !== null) throw new Error("INVALID_PARENT");
        if (!manageableRoot(before.slug)) throw new Error("LEGACY_CATEGORY_READ_ONLY");
        if (before.is_active && !parsed.value.isActive) {
          const children = await tx`
            select count(*)::int as count from public.categories
            where parent_id = ${parsed.value.id}::uuid and is_active = true
          `;
          if (Number(children[0]?.count ?? 0) > 0) throw new Error("ROOT_HAS_ACTIVE_CHILDREN");
        }
      } else {
        if (!parsed.value.parentId) throw new Error("INVALID_PARENT");
        const parents = await tx`
          select id, vertical, is_active from public.categories
          where id = ${parsed.value.parentId}::uuid and parent_id is null and slug like 'catalog-%'
          for update
        `;
        if (!parents.length || String(parents[0].vertical) !== String(before.vertical)) throw new Error("INVALID_PARENT");
        if (parsed.value.isActive && !parents[0].is_active) throw new Error("PARENT_INACTIVE");
        parentId = String(parents[0].id);
      }

      const changed = before.name !== parsed.value.name
        || before.parent_id !== parentId
        || Number(before.sort_order) !== parsed.value.sortOrder
        || Boolean(before.is_active) !== parsed.value.isActive;
      if (!changed) return before;

      const rows = await tx`
        update public.categories
        set parent_id = ${parentId}::uuid,
            name = ${parsed.value.name},
            sort_order = ${parsed.value.sortOrder},
            is_active = ${parsed.value.isActive}
        where id = ${parsed.value.id}::uuid
        returning id, parent_id, name, slug, vertical, sort_order, is_active
      `;
      const after = rows[0];
      await tx`
        insert into public.audit_logs(actor_user_id, action, resource_type, resource_id, metadata)
        values (${userId}::uuid, 'admin.category.updated', 'category', ${parsed.value.id}::uuid,
          jsonb_build_object(
            'before', jsonb_build_object('name', ${before.name}::text, 'slug', ${before.slug}::text,
              'parent_id', ${before.parent_id}::uuid, 'sort_order', ${before.sort_order}::integer, 'is_active', ${before.is_active}::boolean),
            'after', jsonb_build_object('name', ${after.name}::text, 'slug', ${after.slug}::text,
              'parent_id', ${after.parent_id}::uuid, 'sort_order', ${after.sort_order}::integer, 'is_active', ${after.is_active}::boolean)
          ))
      `;
      return after;
    });
    return NextResponse.json({ category });
  } catch (error) {
    console.error(JSON.stringify(getSafeAdminErrorDiagnostics(error, "update")));
    const { status, message } = statusForError(error);
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE() {
  return NextResponse.json({ error: "Kategori tidak dihapus permanen. Nonaktifkan kategori agar produk dan riwayat lama tetap aman." }, { status: 405 });
}

