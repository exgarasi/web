import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { deletePaymentProofObject, uploadPaymentProof } from "@/lib/payment-proof-storage";
import { readMultipartFormDataWithinLimit } from "@/lib/request-form-data";
import { inspectImageHeader } from "@/lib/image-header";

export const runtime = "nodejs";
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_REQUEST_OVERHEAD = 128 * 1024;

function detectImage(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  return inspectImageHeader(bytes)?.mime ?? null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const orderId = searchParams.get("orderId") || "";
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuid.test(orderId)) return NextResponse.json({ error: "Nomor pesanan tidak valid." }, { status: 400 });
  try {
    const order = await withAuthenticatedDb(async (tx, userId) => {
      const rows = await tx`
        select o.id as order_id, o.order_number, o.total_amount, o.shipping_amount,
          o.shipping_confirmed_at, o.currency, o.status as order_status,
          p.id as payment_id, p.payment_method, p.status as payment_status,
          pp.status as proof_status, pp.review_note,
          coalesce((
            select jsonb_agg(jsonb_build_object(
              'sub_order_number', so.sub_order_number,
              'status', so.status,
              'shipments', coalesce((
                select jsonb_agg(jsonb_build_object(
                  'courier_code', sh.courier_code,
                  'service_name', sh.service_name,
                  'tracking_number', sh.tracking_number,
                  'status', sh.status,
                  'shipped_at', sh.shipped_at,
                  'events', coalesce((
                    select jsonb_agg(jsonb_build_object(
                      'event_code', te.event_code,
                      'description', te.description,
                      'event_time', te.event_time
                    ) order by te.event_time desc)
                    from public.tracking_events te where te.shipment_id = sh.id
                  ), '[]'::jsonb)
                ) order by sh.created_at desc)
                from public.shipments sh where sh.sub_order_id = so.id
              ), '[]'::jsonb)
            ) order by so.created_at)
            from public.sub_orders so where so.order_id = o.id
          ), '[]'::jsonb) as fulfillment
        from public.orders o
        join public.payments p on p.order_id=o.id
        left join lateral (
          select status, review_note from public.payment_proofs
          where order_id=o.id order by created_at desc limit 1
        ) pp on true
        where o.id=${orderId}::uuid and o.buyer_user_id=${userId}::uuid
        limit 1
      `;
      return rows[0] ?? null;
    });
    if (!order) return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    return NextResponse.json({ order }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json({ error: "Gagal memuat status pembayaran." }, { status: message === "UNAUTHENTICATED" ? 401 : 500 });
  }
}

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await readMultipartFormDataWithinLimit(request, MAX_FILE_SIZE + MAX_REQUEST_OVERHEAD);
  } catch (error) {
    const tooLarge = error instanceof Error && error.message === "REQUEST_BODY_TOO_LARGE";
    return NextResponse.json(
      { error: tooLarge ? "Ukuran bukti maksimal 5 MB." : "Format unggahan tidak valid." },
      { status: tooLarge ? 413 : 400 },
    );
  }

  const orderId = String(form.get("orderId") ?? "");
  const paymentId = String(form.get("paymentId") ?? "");
  const file = form.get("file");
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuid.test(orderId) || !uuid.test(paymentId) || !(file instanceof File)) {
    return NextResponse.json({ error: "Data bukti pembayaran tidak valid." }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "Ukuran bukti maksimal 5 MB." }, { status: 400 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = detectImage(bytes);
  if (!mimeType) return NextResponse.json({ error: "File harus berupa JPG, PNG, atau WebP valid, maksimal 8.000 piksel per sisi dan 16 megapiksel." }, { status: 415 });
  const extension = mimeType === "image/jpeg" ? "jpg" : mimeType === "image/png" ? "png" : "webp";
  let objectKey = "";
  let uploaded = false;

  try {
    await withAuthenticatedDb(async (tx, userId) => {
      // Keep the order/payment rows locked until the private object and proof
      // record are committed. Admin shipping changes cannot race this upload.
      const rows = await tx`
        select o.id, o.shipping_confirmed_at, o.total_amount,
          p.id as payment_id, p.amount, p.status as payment_status,
          o.status as order_status
        from public.orders o
        join public.payments p on p.order_id=o.id
        where o.id=${orderId}::uuid and p.id=${paymentId}::uuid
          and o.buyer_user_id=${userId}::uuid
        for update of o, p
      `;
      const order = rows[0];
      if (!order) throw new Error("ORDER_NOT_FOUND");
      if (order.order_status !== "pending_payment" || order.payment_status !== "pending") {
        throw new Error("ORDER_NOT_PAYABLE");
      }
      if (!order.shipping_confirmed_at || Number(order.amount) !== Number(order.total_amount)) {
        throw new Error("SHIPPING_NOT_CONFIRMED");
      }

      objectKey = `${userId}/${orderId}/${crypto.randomUUID()}.${extension}`;
      await uploadPaymentProof(objectKey, bytes, mimeType);
      uploaded = true;
      await tx`
        insert into public.payment_proofs
          (payment_id, order_id, uploaded_by, object_key, mime_type, file_size_bytes)
        values
          (${paymentId}::uuid, ${orderId}::uuid, ${userId}::uuid, ${objectKey}, ${mimeType}, ${bytes.byteLength})
      `;
    });

    return NextResponse.json({ success: true, message: "Bukti pembayaran berhasil dikirim dan menunggu verifikasi admin." }, { status: 201 });
  } catch (error) {
    if (uploaded && objectKey) await deletePaymentProofObject(objectKey).catch(() => undefined);
    const message = error instanceof Error ? error.message : "";
    const known: Record<string, { status: number; error: string }> = {
      UNAUTHENTICATED: { status: 401, error: "Silakan masuk terlebih dahulu." },
      ORDER_NOT_FOUND: { status: 404, error: "Pesanan tidak ditemukan." },
      ORDER_NOT_PAYABLE: { status: 409, error: "Pesanan ini tidak lagi menunggu pembayaran." },
      SHIPPING_NOT_CONFIRMED: { status: 409, error: "Tunggu admin mengonfirmasi ongkos kirim dan total akhir sebelum mengunggah bukti." },
      PAYMENT_PROOF_STORAGE_NOT_CONFIGURED: { status: 503, error: "Penyimpanan bukti pembayaran belum dikonfigurasi oleh admin." },
    };
    if (message.includes("payment_proofs_one_pending_per_order") || message.includes("duplicate key")) {
      return NextResponse.json({ error: "Bukti pembayaran sebelumnya masih menunggu pemeriksaan." }, { status: 409 });
    }
    const result = known[message] ?? { status: 500, error: "Terjadi kesalahan saat mengirim bukti pembayaran." };
    console.error("[payment-proof] Submission failed", message);
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
}
