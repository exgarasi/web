import { NextResponse } from "next/server";
import { withAuthenticatedDb } from "@/lib/db-context";
import { publicErrorMessage } from "@/lib/public-error";
import { parseSellerFulfillmentInput } from "@/lib/seller-fulfillment";
import { readSellerJsonBody } from "@/lib/seller-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await readSellerJsonBody(request, 16 * 1024);
  if (!body.ok) {
    return NextResponse.json(
      { error: body.error === "too_large" ? "Permintaan terlalu besar." : "Format permintaan tidak valid." },
      { status: body.error === "too_large" ? 413 : 400 },
    );
  }

  const parsed = parseSellerFulfillmentInput(body.value);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const result = await withAuthenticatedDb(async (tx) => {
      const rows = await tx`
        select public.app_seller_update_fulfillment(
          ${parsed.value.subOrderId}::uuid,
          ${parsed.value.nextStatus},
          ${parsed.value.courierCode},
          ${parsed.value.serviceName},
          ${parsed.value.trackingNumber},
          ${parsed.value.eventDescription}
        ) as result
      `;
      return rows[0]?.result ?? null;
    });
    return NextResponse.json({ fulfillment: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Pembaruan pesanan gagal.";
    const status = message === "UNAUTHENTICATED" ? 401
      : message === "FORBIDDEN" ? 403
      : message === "ORDER_NOT_PAID" || message === "ORDER_NOT_FULFILLABLE" || message === "INVALID_FULFILLMENT_TRANSITION" ? 409
      : message === "SUB_ORDER_NOT_FOUND" ? 404
      : message === "INVALID_SHIPMENT_DETAILS" ? 400
      : 500;
    return NextResponse.json({
      error: publicErrorMessage(error, "Pembaruan pesanan gagal.", {
        UNAUTHENTICATED: "Silakan masuk terlebih dahulu.",
        FORBIDDEN: "Akun ini tidak memiliki izin memproses pesanan toko.",
        ORDER_NOT_PAID: "Pesanan belum terverifikasi lunas.",
        ORDER_NOT_FULFILLABLE: "Status pesanan tidak lagi mengizinkan pemrosesan atau pengiriman.",
        INVALID_FULFILLMENT_TRANSITION: "Perubahan status pesanan tidak sesuai urutan.",
        SUB_ORDER_NOT_FOUND: "Pesanan tidak ditemukan.",
        INVALID_SHIPMENT_DETAILS: "Informasi kurir atau resi tidak valid.",
      }),
    }, { status });
  }
}

