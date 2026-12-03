import { createHmac, randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { maskWhatsAppPhone, normalizeWhatsAppPhone } from "@/lib/seller-whatsapp-otp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function digest(userId: string, phone: string, code: string, secret: string) {
  return createHmac("sha256", secret).update(`${userId}:${phone}:${code}`).digest("hex");
}

export async function POST() {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const templateName = process.env.WHATSAPP_OTP_TEMPLATE_NAME?.trim();
  const secret = process.env.AUTH_SECRET?.trim();
  const graphVersion = process.env.WHATSAPP_GRAPH_API_VERSION?.trim() || "v23.0";
  if (!token || !phoneNumberId || !templateName || !secret) {
    return NextResponse.json({ error: "Verifikasi WhatsApp belum dikonfigurasi. Hubungi Admin." }, { status: 503 });
  }

  try {
    const result = await withAuthenticatedDb(async (tx) => {
      const rows = await tx`select id, phone from public.users where id=public.app_current_user_id() limit 1 for update`;
      const user = rows[0];
      if (!user?.phone) throw new Error("PHONE_REQUIRED");
      const phone = normalizeWhatsAppPhone(String(user.phone));
      if (!phone) throw new Error("INVALID_PHONE");
      const existing = await tx`select phone_e164, sent_at, hourly_window_started_at, hourly_send_count from public.seller_whatsapp_otps where user_id=${user.id}::uuid for update`;
      const previous = existing[0];
      if (previous && previous.phone_e164 === phone && Date.now() - new Date(String(previous.sent_at)).getTime() < 60_000) {
        throw new Error("OTP_COOLDOWN");
      }
      const hourlyCount = previous && previous.phone_e164 === phone && Date.now() - new Date(String(previous.hourly_window_started_at)).getTime() < 3_600_000
        ? Number(previous.hourly_send_count) + 1 : 1;
      if (hourlyCount > 5) throw new Error("OTP_RATE_LIMIT");
      const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
      const otpHash = digest(String(user.id), phone, code, secret);
      await tx`insert into public.seller_whatsapp_otps(user_id,phone_e164,otp_hash,expires_at,sent_at,hourly_window_started_at,hourly_send_count,attempts)
        values(${user.id}::uuid,${phone},${otpHash},now()+interval '5 minutes',now(),
          case when ${hourlyCount}=1 then now() else (select hourly_window_started_at from public.seller_whatsapp_otps where user_id=${user.id}::uuid) end,
          ${hourlyCount},0)
        on conflict(user_id) do update set phone_e164=excluded.phone_e164,otp_hash=excluded.otp_hash,
          expires_at=excluded.expires_at,sent_at=excluded.sent_at,
          hourly_window_started_at=case when ${hourlyCount}=1 then now() else seller_whatsapp_otps.hourly_window_started_at end,
          hourly_send_count=excluded.hourly_send_count,attempts=0`;
      return { userId: String(user.id), phone, code };
    });

    let response: Response;
    try {
      response = await fetch(`https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: result.phone.replace("+", ""),
          type: "template",
          template: {
            name: templateName,
            language: { code: process.env.WHATSAPP_OTP_TEMPLATE_LANGUAGE?.trim() || "id" },
            components: [{ type: "body", parameters: [{ type: "text", text: result.code }] }],
          },
        }),
        signal: AbortSignal.timeout(12_000),
      });
    } catch (providerError) {
      // A network failure must not leave an undelivered OTP blocking the
      // seller behind the 60-second cooldown.
      await withAuthenticatedDb((tx) => tx`update public.seller_whatsapp_otps set otp_hash=repeat('0',64), expires_at=now(), sent_at=now()-interval '61 seconds' where user_id=${result.userId}::uuid`);
      console.error("[seller-whatsapp] provider request failed", {
        error: providerError instanceof Error ? providerError.name : "unknown",
      });
      return NextResponse.json({ error: "Layanan WhatsApp tidak merespons. Coba kirim OTP kembali." }, { status: 502 });
    }
    if (!response.ok) {
      console.error("[seller-whatsapp] provider rejected OTP", { status: response.status });
      await withAuthenticatedDb((tx) => tx`update public.seller_whatsapp_otps set otp_hash=repeat('0',64), expires_at=now(), sent_at=now()-interval '61 seconds' where user_id=${result.userId}::uuid`);
      return NextResponse.json({ error: "OTP WhatsApp gagal dikirim. Periksa konfigurasi layanan dan coba lagi." }, { status: 502 });
    }
    return NextResponse.json({ ok: true, expiresInSeconds: 300, maskedPhone: maskWhatsAppPhone(result.phone) });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const status = code === "UNAUTHENTICATED" ? 401 : code === "PHONE_REQUIRED" || code === "INVALID_PHONE" ? 400 : code === "OTP_COOLDOWN" || code === "OTP_RATE_LIMIT" ? 429 : 500;
    const messages: Record<string,string> = {
      UNAUTHENTICATED: "Silakan masuk kembali.",
      PHONE_REQUIRED: "Isi nomor WhatsApp terlebih dahulu di Informasi Pribadi.",
      INVALID_PHONE: "Gunakan nomor WhatsApp Indonesia yang valid.",
      OTP_COOLDOWN: "Tunggu 60 detik sebelum meminta kode baru.",
      OTP_RATE_LIMIT: "Batas 5 pengiriman OTP per jam tercapai.",
    };
    return NextResponse.json({ error: messages[code] || "Tidak dapat mengirim OTP WhatsApp." }, { status });
  }
}
