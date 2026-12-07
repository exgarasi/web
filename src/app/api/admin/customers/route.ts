import { NextResponse } from "next/server";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { createAdminRoute } from "@/lib/admin-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = createAdminRoute("users.manage", getAdminAccess, async (request) => {
  const term = new URL(request.url).searchParams.get("q")?.trim().slice(0, 100) ?? "";
  const users = await withAuthenticatedDb((tx) => tx`
    select u.id,u.full_name,u.email,u.status::text as status,u.created_at,
      coalesce(array_agg(distinct ur.role) filter(where ur.role is not null),array[]::text[]) as roles,
      count(distinct o.id)::int as order_count
    from public.users u left join public.user_roles ur on ur.user_id=u.id
    left join public.orders o on o.buyer_user_id=u.id
    where (${term}='' or u.full_name ilike ${`%${term}%`} or u.email ilike ${`%${term}%`})
    group by u.id order by u.created_at desc limit 200
  `);
  return NextResponse.json({ customers: users });
});

function isInsufficientPrivilege(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error
    && (error as { code?: unknown }).code === "42501";
}

export const PATCH = createAdminRoute("users.manage", getAdminAccess, async (request, access) => {
  const body = await request.json().catch(() => null) as { userId?: string; status?: string } | null;
  const userId = body?.userId ?? "";
  const status = body?.status;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId) || !["active", "suspended"].includes(status ?? ""))
    return NextResponse.json({ error: "Status akun atau ID tidak valid." }, { status: 400 });
  const nextStatus = status as "active" | "suspended";
  if (userId === access.user.id) return NextResponse.json({ error: "Admin tidak dapat menangguhkan akunnya sendiri." }, { status: 400 });
  const superAdmin = access.roles.includes("super_admin");
  try {
    await withAuthenticatedDb(async (tx) => {
      const target = await tx`select u.status::text as status, exists(select 1 from public.user_roles ur where ur.user_id=u.id and ur.role in ('admin','super_admin')) as is_admin from public.users u where u.id=${userId}::uuid for update`;
      if (!target.length) throw new Error("USER_NOT_FOUND");
      if (target[0].is_admin && !superAdmin) throw new Error("PRIVILEGED_ACCOUNT");
      if (target[0].status === nextStatus) return;
      await tx`update public.users set status=${nextStatus}::public.user_status, updated_at=now() where id=${userId}::uuid`;
      await tx`insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,metadata)
        values(public.app_current_user_id(),'admin.customer_status_changed','user',${userId}::uuid,
        jsonb_build_object('previous_status',${String(target[0].status)}::text,'status',${nextStatus}::text))`;
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isInsufficientPrivilege(error)) {
      return NextResponse.json({
        code: "ACCOUNT_STATUS_CHANGE_NOT_CONFIGURED",
        error: "Perubahan status akun belum dikonfigurasi. Hubungi administrator platform.",
      }, { status: 503 });
    }
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json({ error: message === "USER_NOT_FOUND" ? "Akun tidak ditemukan." : message === "PRIVILEGED_ACCOUNT" ? "Hanya Super Admin yang dapat mengubah status akun admin." : message === "UNAUTHENTICATED" ? "Silakan masuk kembali." : "Status akun gagal diperbarui." }, { status: ["USER_NOT_FOUND"].includes(message) ? 404 : ["PRIVILEGED_ACCOUNT"].includes(message) ? 403 : message === "UNAUTHENTICATED" ? 401 : 500 });
  }
});

