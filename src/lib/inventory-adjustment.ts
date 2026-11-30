const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_ADJUSTMENT = 100_000;

export type InventoryAdjustmentInput = {
  listingId: string;
  quantityDelta: number;
  note: string;
};

export function parseInventoryAdjustmentInput(value: unknown):
  | { ok: true; value: InventoryAdjustmentInput }
  | { ok: false; error: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, error: "Listing, jumlah penyesuaian, atau catatan stok tidak valid." };
  }
  const body = value as Record<string, unknown>;
  const listingId = typeof body.listingId === "string" ? body.listingId.trim() : "";
  const quantityDelta = body.quantityDelta;
  const note = typeof body.note === "string" ? body.note.trim() : "";

  if (!UUID.test(listingId)
    || typeof quantityDelta !== "number"
    || !Number.isSafeInteger(quantityDelta)
    || quantityDelta === 0
    || Math.abs(quantityDelta) > MAX_ADJUSTMENT
    || note.length < 3
    || note.length > 500) {
    return { ok: false, error: "Listing, jumlah penyesuaian, atau catatan stok tidak valid." };
  }
  return { ok: true, value: { listingId, quantityDelta, note } };
}
