export const AUCTION_DEPOSIT_TIERS_IDR = [
  { maxStartingPrice: 499_999, deposit: 25_000 },
  { maxStartingPrice: 2_000_000, deposit: 50_000 },
  { maxStartingPrice: 5_000_000, deposit: 100_000 },
  { maxStartingPrice: 10_000_000, deposit: 250_000 },
  { maxStartingPrice: Number.POSITIVE_INFINITY, deposit: 500_000 },
] as const;

export const AUCTION_ANTI_SNIPE_WINDOW_SECONDS = 180;
export const AUCTION_ANTI_SNIPE_EXTENSION_SECONDS = 180;
export const AUCTION_WINNER_PAYMENT_DEADLINE_HOURS = 24;

export type AuctionDepositSettlement =
  | "release_to_available"
  | "credit_to_winning_order"
  | "forfeit_to_platform_suspense"
  | "hold_for_review";

export function getAuctionDepositAmountIdr(startingPrice: number): number {
  if (!Number.isSafeInteger(startingPrice) || startingPrice <= 0) {
    throw new RangeError("Starting price must be a positive safe integer in IDR.");
  }

  const tier = AUCTION_DEPOSIT_TIERS_IDR.find(
    ({ maxStartingPrice }) => startingPrice <= maxStartingPrice,
  );

  if (!tier) throw new RangeError("No deposit tier is configured.");
  return tier.deposit;
}

export function shouldExtendAuctionForBid(
  endsAtEpochMs: number,
  bidReceivedAtEpochMs: number,
): boolean {
  if (
    !Number.isSafeInteger(endsAtEpochMs) ||
    !Number.isSafeInteger(bidReceivedAtEpochMs)
  ) {
    throw new RangeError("Auction timestamps must be safe integer epoch milliseconds.");
  }

  const remainingMs = endsAtEpochMs - bidReceivedAtEpochMs;
  return remainingMs >= 0 &&
    remainingMs <= AUCTION_ANTI_SNIPE_WINDOW_SECONDS * 1_000;
}

export function getAuctionEndAfterAcceptedBid(
  currentEndsAtEpochMs: number,
  bidReceivedAtEpochMs: number,
): number {
  if (!Number.isSafeInteger(currentEndsAtEpochMs)) {
    throw new RangeError("Auction end time must be a safe integer epoch timestamp.");
  }

  if (!shouldExtendAuctionForBid(currentEndsAtEpochMs, bidReceivedAtEpochMs)) {
    return currentEndsAtEpochMs;
  }

  return currentEndsAtEpochMs + AUCTION_ANTI_SNIPE_EXTENSION_SECONDS * 1_000;
}

export function getAuctionDepositSettlement(input: {
  auctionCancelled: boolean;
  isWinner: boolean;
  winnerPaid: boolean;
  disputeHold: boolean;
}): AuctionDepositSettlement {
  if (input.disputeHold) return "hold_for_review";
  if (input.auctionCancelled) return "release_to_available";
  if (!input.isWinner) return "release_to_available";
  if (input.winnerPaid) return "credit_to_winning_order";
  return "forfeit_to_platform_suspense";
}

export function getWinnerPaymentDeadlineEpochMs(auctionEndedAtEpochMs: number): number {
  if (!Number.isSafeInteger(auctionEndedAtEpochMs) || auctionEndedAtEpochMs < 0) {
    throw new RangeError("Auction end time must be a valid epoch timestamp.");
  }

  return auctionEndedAtEpochMs + AUCTION_WINNER_PAYMENT_DEADLINE_HOURS * 60 * 60 * 1_000;
}
