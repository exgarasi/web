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

function errorDetails(error: unknown): { code: string; message: string } {
  if (!error || typeof error !== "object") return { code: "", message: "" };
  const value = error as { code?: unknown; message?: unknown };
  return {
    code: typeof value.code === "string" ? value.code : "",
    message: typeof value.message === "string" ? value.message : "",
  };
}

export const PATCH = createAdminRoute("users.manage", getAdminAccess, async (request, access) => {
  const body = await request.json().catch(() => null) as { userId?: string; status?: string } | null;
  const userId = body?.userId ?? "";
  const status = body?.status;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId) || !["active", "suspended"].includes(status ?? ""))
    return NextResponse.json({ error: "Status akun atau ID tidak valid." }, { status: 400 });
  const nextStatus = status as "active" | "suspended";
  if (userId === access.user.id) return NextResponse.json({ error: "Admin tidak dapat menangguhkan akunnya sendiri." }, { status: 400 });

  try {
    const result = await withAuthenticatedDb(async (tx) => {
      const rows = await tx`
        select user_id, previous_status, new_status, changed
        from public.app_admin_set_customer_status(${userId}::uuid, ${nextStatus}::text)
      `;
      return rows[0] ?? null;
    });
    if (!result) return NextResponse.json({ error: "Status akun gagal diperbarui." }, { status: 500 });
    return NextResponse.json({ ok: true, changed: result.changed });
  } catch (error) {
    const { code, message } = errorDetails(error);
    if (code === "42883" || (code === "42501" && !["FORBIDDEN", "PRIVILEGED_ACCOUNT"].includes(message))) {
      return NextResponse.json({
        code: "ACCOUNT_STATUS_CHANGE_NOT_CONFIGURED",
        error: "Perubahan status akun belum dikonfigurasi. Hubungi administrator platform.",
      }, { status: 503 });
    }
    if (message === "USER_NOT_FOUND") return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
    if (message === "PRIVILEGED_ACCOUNT") return NextResponse.json({ error: "Hanya Super Admin yang dapat mengubah status akun admin." }, { status: 403 });
    if (message === "FORBIDDEN") return NextResponse.json({ error: "Anda tidak berwenang mengubah status akun ini." }, { status: 403 });
    if (message === "SELF_CHANGE" || message === "INVALID_STATUS") return NextResponse.json({ error: "Status akun atau ID tidak valid." }, { status: 400 });
    if (message === "UNAUTHENTICATED") return NextResponse.json({ error: "Silakan masuk kembali." }, { status: 401 });
    return NextResponse.json({ error: "Status akun gagal diperbarui." }, { status: 500 });
  }
});
