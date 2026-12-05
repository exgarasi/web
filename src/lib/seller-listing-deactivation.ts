const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseSellerListingId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const listingId = value.trim();
  return UUID.test(listingId) ? listingId : null;
}

