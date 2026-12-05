import { NextResponse } from "next/server";
import { getAdminAccess } from "@/lib/admin-permissions";
import { withAuthenticatedDb } from "@/lib/db-context";
import { createAdminRoute } from "@/lib/admin-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PATCH = createAdminRoute("settings.manage", getAdminAccess, async (request, access) => {
  if (!access.roles.some((role) => role === "admin" || role === "super_admin")) return NextResponse.json({ error: "Pengaturan kontak resmi hanya untuk Admin dan Super Admin." }, { status: 403 });
  const body = await request.json().catch(() => null) as { supportPhone?: string; supportEmail?: string } | null;
  const phone = body?.supportPhone?.trim() ?? "";
  const email = body?.supportEmail?.trim().toLowerCase() ?? "";
  if ((phone && !/^\+[1-9]\d{7,14}$/.test(phone)) || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return NextResponse.json({ error: "Gunakan nomor WhatsApp format internasional (+62…) dan alamat email yang valid." }, { status: 400 });
  try {
    await withAuthenticatedDb(async (tx) => {
      const official = await tx`select id,support_phone,support_email from public.stores where store_type='official' order by created_at asc limit 1 for update`;
      if (!official.length) throw new Error("OFFICIAL_STORE_NOT_FOUND");
      const row = official[0];
      const nextPhone = phone || row.support_phone;
      const nextEmail = email || row.support_email;
      if (nextPhone === row.support_phone && nextEmail === row.support_email) return;
      await tx`update public.stores set support_phone=${nextPhone},support_email=${nextEmail},updated_at=now() where id=${row.id}`;
      await tx`insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,metadata)
        values(public.app_current_user_id(),'admin.official_contact_changed','store',${row.id}::uuid,
        jsonb_build_object('support_phone_changed',${nextPhone !== row.support_phone},'support_email_changed',${nextEmail !== row.support_email}))`;
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json({ error: message === "OFFICIAL_STORE_NOT_FOUND" ? "Toko resmi belum dikonfigurasi." : message === "UNAUTHENTICATED" ? "Silakan masuk kembali." : "Kontak resmi gagal diperbarui." }, { status: message === "OFFICIAL_STORE_NOT_FOUND" ? 409 : message === "UNAUTHENTICATED" ? 401 : 500 });
  }
});
