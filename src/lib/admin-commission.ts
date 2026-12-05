export type CommissionScope = "seller" | "category" | "global";

export function resolveCommissionRate(input: {
  sellerRateBps: number | null;
  categoryRateBps: number | null;
  globalRateBps: number | null;
}): { scope: CommissionScope; rateBps: number } | null {
  if (input.sellerRateBps !== null) return { scope: "seller", rateBps: input.sellerRateBps };
  if (input.categoryRateBps !== null) return { scope: "category", rateBps: input.categoryRateBps };
  if (input.globalRateBps !== null) return { scope: "global", rateBps: input.globalRateBps };
  return null;
}

export function isValidCommissionRate(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 10_000;
}
