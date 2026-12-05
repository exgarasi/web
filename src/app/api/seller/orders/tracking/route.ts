import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { publicErrorMessage } from "@/lib/public-error";
import { readSellerJsonBody } from "@/lib/seller-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const parsedBody = await readSellerJsonBody(request, 16 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.error === "too_large" ? "Permintaan terlalu besar." : "Format permintaan tidak valid." },
      { status: parsedBody.error === "too_large" ? 413 : 400 },
    );
  }

  const body = parsedBody.value as {
    subOrderId?: unknown;
    description?: unknown;
  } | null;
  const subOrderId = typeof body?.subOrderId === "string" ? body.subOrderId.trim() : "";
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  if (!UUID.test(subOrderId) || description.length < 3 || description.length > 500) {
    return NextResponse.json({ error: "ID pesanan atau keterangan tracking tidak valid." }, { status: 400 });
  }

  try {
    const result = await withAuthenticatedDb(async (tx) => {
      const rows = await tx`
        select public.app_seller_add_tracking_event(
          ${subOrderId}::uuid, ${description}::text
        ) as event_id
      `;
      return rows[0]?.event_id ?? null;
    });
    return NextResponse.json({ success: true, eventId: result }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "UNAUTHENTICATED" ? 401
      : message === "FORBIDDEN" ? 403
      : message === "SUB_ORDER_NOT_FOUND" || message === "SHIPMENT_NOT_FOUND" ? 404
      : message === "ORDER_NOT_SHIPPED" || message === "ORDER_NOT_PAID" ? 409
      : message === "INVALID_TRACKING_DESCRIPTION" ? 400
      : 500;
    return NextResponse.json({
      error: publicErrorMessage(error, "Gagal menambahkan pembaruan tracking.", {
        UNAUTHENTICATED: "Silakan masuk terlebih dahulu.",
        FORBIDDEN: "Akun ini tidak memiliki izin mengelola pengiriman toko.",
        SUB_ORDER_NOT_FOUND: "Pesanan tidak ditemukan.",
        SHIPMENT_NOT_FOUND: "Data pengiriman tidak ditemukan.",
        ORDER_NOT_SHIPPED: "Pembaruan tracking hanya tersedia setelah pesanan dikirim.",
        ORDER_NOT_PAID: "Pesanan belum terverifikasi lunas.",
        INVALID_TRACKING_DESCRIPTION: "Keterangan tracking harus berisi 3–500 karakter.",
      }),
    }, { status });
  }
}

