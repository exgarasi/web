export type SellerStoreDescriptionResult =
  | { ok: true; value: string | null }
  | { ok: false };

export function parseSellerStoreDescription(value: unknown): SellerStoreDescriptionResult {
  if (typeof value !== "string") return { ok: false };
  const description = value.trim();
  if (description.length > 2000) return { ok: false };
  return { ok: true, value: description || null };
}

