const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_ADJUSTMENT = 100_000;

export type InventoryAdjustmentInput = {
  listingId: string;
  quantityDelta: number;
  note: string;
};

export type InventoryAdjustmentSnapshot = {
  physicalStock: number;
  reservedStock: number;
  availableStock: number;
};

export type InventoryAdjustmentOutcome =
  | { kind: "success"; inventory: InventoryAdjustmentSnapshot }
  | { kind: "failure"; message: string }
  | { kind: "unknown" };

export function classifyInventoryAdjustmentOutcome(input: {
  status: number | null;
  bodyParsed: boolean;
  ok: boolean;
  inventory?: unknown;
  error?: unknown;
}): InventoryAdjustmentOutcome {
  if (input.status === null || !input.bodyParsed) return { kind: "unknown" };
  if (!input.ok) {
    if (input.status >= 500) return { kind: "unknown" };
    return {
      kind: "failure",
      message: typeof input.error === "string" && input.error.trim()
        ? input.error
        : "Penyesuaian stok gagal.",
    };
  }
  if (input.status < 200 || input.status >= 300 || !input.inventory || typeof input.inventory !== "object") {
    return { kind: "unknown" };
  }
  const inventory = input.inventory as Record<string, unknown>;
  const fields = [inventory.physicalStock, inventory.reservedStock, inventory.availableStock];
  if (fields.some((value) => typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)) {
    return { kind: "unknown" };
  }
  return { kind: "success", inventory: inventory as InventoryAdjustmentSnapshot };
}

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

