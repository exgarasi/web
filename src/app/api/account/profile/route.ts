import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { isValidOptionalPhone } from "@/lib/phone-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const profile = await withAuthenticatedDb(async (tx) => {
      const rows = await tx`
        select full_name, email, phone
        from public.users
        where id = public.app_current_user_id()
        limit 1
      `;
      return rows[0] ?? null;
    });
    if (!profile) return NextResponse.json({ error: "Profil tidak ditemukan." }, { status: 404 });
    return NextResponse.json({ profile });
  } catch (error) {
    const unauthenticated = error instanceof Error && error.message === "UNAUTHENTICATED";
    return NextResponse.json({ error: unauthenticated ? "Silakan masuk kembali." : "Gagal memuat profil." }, { status: unauthenticated ? 401 : 500 });
  }
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null) as { fullName?: unknown; phone?: unknown } | null;
  const fullName = typeof body?.fullName === "string" ? body.fullName.trim() : "";
  const phone = typeof body?.phone === "string" ? body.phone.trim() : "";
  if (fullName.length < 2 || fullName.length > 120)
    return NextResponse.json({ error: "Nama harus terdiri dari 2–120 karakter." }, { status: 400 });
  if (!isValidOptionalPhone(phone))
    return NextResponse.json({ error: "Format nomor telepon tidak valid." }, { status: 400 });

  try {
    const updated = await withAuthenticatedDb(async (tx) => {
      const current = await tx`
        select u.phone, exists(
          select 1 from public.user_roles ur where ur.user_id=u.id and ur.role='seller'
        ) as is_seller
        from public.users u where u.id=public.app_current_user_id() for update
      `;
      if (current[0]?.is_seller && String(current[0]?.phone ?? "") !== phone) {
        throw new Error("SELLER_PHONE_CHANGE_REQUIRES_REVERIFICATION");
      }
      const rows = await tx`
        update public.users
        set full_name = ${fullName}, phone = nullif(${phone}, ''),
            whatsapp_verified_at = case when phone is distinct from nullif(${phone}, '') then null else whatsapp_verified_at end,
            whatsapp_verified_phone = case when phone is distinct from nullif(${phone}, '') then null else whatsapp_verified_phone end,
            updated_at = now()
        where id = public.app_current_user_id()
        returning full_name, email, phone
      `;
      return rows[0] ?? null;
    });
    if (!updated) return NextResponse.json({ error: "Profil tidak ditemukan." }, { status: 404 });
    return NextResponse.json({ profile: updated });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const unauthenticated = code === "UNAUTHENTICATED";
    const sellerPhoneChange = code === "SELLER_PHONE_CHANGE_REQUIRES_REVERIFICATION";
    return NextResponse.json({ error: unauthenticated ? "Silakan masuk kembali." : sellerPhoneChange ? "Perubahan nomor WhatsApp Seller memerlukan proses verifikasi ulang melalui Admin." : "Gagal menyimpan profil." }, { status: unauthenticated ? 401 : sellerPhoneChange ? 409 : 500 });
  }
}
