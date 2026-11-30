export const SELLER_FULFILLMENT_STATUSES = [
  "awaiting_fulfillment",
  "processing",
  "ready_to_ship",
  "shipped",
] as const;

export type SellerFulfillmentStatus = typeof SELLER_FULFILLMENT_STATUSES[number];

export type SellerFulfillmentInput = {
  subOrderId: string;
  nextStatus: "processing" | "ready_to_ship" | "shipped";
  courierCode: string | null;
  serviceName: string | null;
  trackingNumber: string | null;
  eventDescription: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const COURIER = /^[a-z0-9][a-z0-9_-]{1,31}$/i;
const TRACKING = /^[a-z0-9][a-z0-9-]{3,63}$/i;

export function parseSellerFulfillmentInput(value: unknown):
  | { ok: true; value: SellerFulfillmentInput }
  | { ok: false; error: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, error: "Format permintaan tidak valid." };
  }
  const body = value as Record<string, unknown>;
  const subOrderId = typeof body.subOrderId === "string" ? body.subOrderId.trim() : "";
  const nextStatus = body.nextStatus;
  const courierCode = typeof body.courierCode === "string" ? body.courierCode.trim().toLowerCase() : "";
  const serviceName = typeof body.serviceName === "string" ? body.serviceName.trim() : "";
  const trackingNumber = typeof body.trackingNumber === "string" ? body.trackingNumber.trim() : "";
  const eventDescription = typeof body.eventDescription === "string" ? body.eventDescription.trim() : "";

  if (!UUID.test(subOrderId)) return { ok: false, error: "ID pesanan tidak valid." };
  if (nextStatus !== "processing" && nextStatus !== "ready_to_ship" && nextStatus !== "shipped") {
    return { ok: false, error: "Status pesanan tidak diizinkan." };
  }
  if (serviceName.length > 80 || eventDescription.length > 500) {
    return { ok: false, error: "Nama layanan atau keterangan tracking terlalu panjang." };
  }
  if (nextStatus === "shipped") {
    if (!COURIER.test(courierCode) || !TRACKING.test(trackingNumber)) {
      return { ok: false, error: "Kode kurir atau nomor resi tidak valid." };
    }
    if (eventDescription.length < 3) {
      return { ok: false, error: "Keterangan pengiriman minimal 3 karakter." };
    }
  }

  return {
    ok: true,
    value: {
      subOrderId,
      nextStatus,
      courierCode: courierCode || null,
      serviceName: serviceName || null,
      trackingNumber: trackingNumber || null,
      eventDescription: eventDescription || null,
    },
  };
}

export function isAllowedSellerFulfillmentTransition(
  current: string,
  next: string,
): boolean {
  return (current === "awaiting_fulfillment" && next === "processing")
    || (current === "processing" && next === "ready_to_ship")
    || (current === "ready_to_ship" && next === "shipped")
    || (current === "shipped" && next === "shipped");
}
