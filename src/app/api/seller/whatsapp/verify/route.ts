import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { isValidWhatsAppOtp } from "@/lib/seller-whatsapp-otp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function normalizePhone(value: string) {
  const digits = value.replace(/[^0-9]/g, "");
  if (/^08[0-9]{8,11}$/.test(digits)) return `+62${digits.slice(1)}`;
  if (/^628[0-9]{8,11}$/.test(digits)) return `+${digits}`;
  if (/^8[0-9]{8,11}$/.test(digits)) return `+62${digits}`;
  return null;
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { code?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  if (!isValidWhatsAppOtp(code)) {
    return NextResponse.json({ error: "Masukkan kode OTP 6 digit." }, { status: 400 });
  }
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret) return NextResponse.json({ error: "Layanan verifikasi belum dikonfigurasi." }, { status: 503 });

  try {
    const verified = await withAuthenticatedDb(async (tx) => {
      const users = await tx`select id,phone from public.users where id=public.app_current_user_id() limit 1 for update`;
      const user = users[0];
      if (!user?.phone) throw new Error("PHONE_REQUIRED");
      const phone = normalizePhone(String(user.phone));
      if (!phone) throw new Error("INVALID_PHONE");
      const rows = await tx`select otp_hash,phone_e164,expires_at,attempts from public.seller_whatsapp_otps where user_id=${user.id}::uuid for update`;
      const otp = rows[0];
      if (!otp || otp.phone_e164 !== phone || new Date(String(otp.expires_at)).getTime() <= Date.now()) {
        throw new Error("OTP_EXPIRED");
      }
      if (Number(otp.attempts) >= 5) throw new Error("OTP_ATTEMPTS_EXCEEDED");

      const expected = createHmac("sha256", secret).update(`${user.id}:${phone}:${code}`).digest();
      const stored = Buffer.from(String(otp.otp_hash), "hex");
      const valid = stored.length === expected.length && timingSafeEqual(stored, expected);
      if (!valid) {
        // Return normally so the transaction commits the failed-attempt counter.
        await tx`update public.seller_whatsapp_otps set attempts=attempts+1 where user_id=${user.id}::uuid`;
        return false;
      }

      await tx`update public.users set whatsapp_verified_at=now(),whatsapp_verified_phone=${phone},updated_at=now() where id=${user.id}::uuid`;
      await tx`delete from public.seller_whatsapp_otps where user_id=${user.id}::uuid`;
      return true;
    });

    if (!verified) return NextResponse.json({ error: "Kode OTP salah." }, { status: 400 });
    return NextResponse.json({ ok: true, verified: true });
  } catch (error) {
    const errorCode = error instanceof Error ? error.message : "";
    const status = errorCode === "UNAUTHENTICATED" ? 401
      : errorCode === "PHONE_REQUIRED" || errorCode === "INVALID_PHONE" ? 400 : 400;
    const messages: Record<string,string> = {
      UNAUTHENTICATED: "Silakan masuk kembali.",
      PHONE_REQUIRED: "Isi nomor WhatsApp terlebih dahulu di Informasi Pribadi.",
      INVALID_PHONE: "Gunakan nomor WhatsApp Indonesia yang valid.",
      OTP_EXPIRED: "Kode OTP tidak ditemukan atau sudah kedaluwarsa. Minta kode baru.",
      OTP_ATTEMPTS_EXCEEDED: "Batas percobaan tercapai. Minta kode baru.",
    };
    return NextResponse.json({ error: messages[errorCode] || "Verifikasi WhatsApp gagal." }, { status });
  }
}
