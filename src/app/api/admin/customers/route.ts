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

function isStatusControlUnavailable(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) return false;
  const databaseError = error as { code?: unknown; message?: unknown };
  return databaseError.code === "42883"
    || (databaseError.code === "42501" && databaseError.message !== "FORBIDDEN");
}

export const PATCH = createAdminRoute("users.manage", getAdminAccess, async (request, access) => {
  const body = await request.json().catch(() => null) as { userId?: string; status?: string } | null;
  const userId = body?.userId ?? "";
  const status = body?.status;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId) || !["active", "suspended"].includes(status ?? ""))
    return NextResponse.json({ error: "Status akun atau ID tidak valid." }, { status: 400 });
  const nextStatus = status as "active" | "suspended";
  if (userId === access.user.id) return NextResponse.json({ error: "Admin tidak dapat mengubah status akunnya sendiri." }, { status: 400 });
  try {
    await withAuthenticatedDb(async (tx) => {
      const result = await tx`
        select public.app_admin_set_user_status(${userId}::uuid, ${nextStatus}::text) as status
      `;
      if (!result.length) throw new Error("STATUS_RESULT_MISSING");
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isStatusControlUnavailable(error)) {
      return NextResponse.json({
        code: "ACCOUNT_STATUS_CONTROL_UNAVAILABLE",
        error: "Kontrol status akun belum tersedia. Hubungi administrator platform.",
      }, { status: 503 });
    }
    const message = error instanceof Error ? error.message : "";
    const forbidden = message === "PRIVILEGED_ACCOUNT"
      || message === "PRIVILEGED_ACCOUNT_SUSPENSION_BLOCKED"
      || message === "FORBIDDEN";
    const invalid = message === "INVALID_USER_STATUS" || message === "SELF_STATUS_CHANGE";
    return NextResponse.json({
      error: message === "USER_NOT_FOUND" ? "Akun tidak ditemukan."
        : message === "PRIVILEGED_ACCOUNT" ? "Status akun Admin hanya dapat dipulihkan oleh Super Admin."
          : message === "PRIVILEGED_ACCOUNT_SUSPENSION_BLOCKED" ? "Akun Admin tidak dapat ditangguhkan."
          : message === "FORBIDDEN" ? "Anda tidak memiliki izin untuk mengubah status akun."
            : message === "UNAUTHENTICATED" ? "Silakan masuk kembali."
              : invalid ? "Status akun atau target perubahan tidak valid."
                : "Status akun gagal diperbarui.",
    }, { status: message === "USER_NOT_FOUND" ? 404 : forbidden ? 403 : invalid ? 400 : message === "UNAUTHENTICATED" ? 401 : 500 });
  }
});

