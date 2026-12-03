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


export type AuctionBidValidationInput = {
  auctionStatus: "DRAFT" | "PENDING_APPROVAL" | "LIVE" | "ENDED" | "CANCELLED";
  auctionCurrency: string;
  bidderUserId: string;
  sellerUserId: string;
  bidAmount: number;
  currentPrice: number;
  minimumIncrement: number;
  endsAtEpochMs: number;
  receivedAtEpochMs: number;
};

export type AuctionBidValidation =
  | { valid: true; minimumNextBid: number }
  | {
      valid: false;
      reason:
        | "auction_not_live"
        | "currency_not_supported"
        | "seller_cannot_bid"
        | "invalid_bid_amount"
        | "invalid_minimum_increment"
        | "bid_below_minimum"
        | "auction_ended";
      minimumNextBid?: number;
    };

/**
 * Advisory domain validation. The database transaction remains authoritative:
 * it must lock the auction row and repeat every check using database time.
 */
export function validateAuctionBid(
  input: AuctionBidValidationInput,
): AuctionBidValidation {
  if (input.auctionStatus !== "LIVE") {
    return { valid: false, reason: "auction_not_live" };
  }
  if (input.auctionCurrency !== "IDR") {
    return { valid: false, reason: "currency_not_supported" };
  }
  if (input.bidderUserId === input.sellerUserId) {
    return { valid: false, reason: "seller_cannot_bid" };
  }
  if (
    !Number.isSafeInteger(input.currentPrice) ||
    input.currentPrice < 0 ||
    !Number.isSafeInteger(input.bidAmount) ||
    input.bidAmount <= 0
  ) {
    return { valid: false, reason: "invalid_bid_amount" };
  }
  if (!Number.isSafeInteger(input.minimumIncrement) || input.minimumIncrement <= 0) {
    return { valid: false, reason: "invalid_minimum_increment" };
  }
  if (
    !Number.isSafeInteger(input.endsAtEpochMs) ||
    !Number.isSafeInteger(input.receivedAtEpochMs) ||
    input.receivedAtEpochMs < 0
  ) {
    return { valid: false, reason: "auction_ended" };
  }
  if (input.receivedAtEpochMs >= input.endsAtEpochMs) {
    return { valid: false, reason: "auction_ended" };
  }

  const minimumNextBid = input.currentPrice + input.minimumIncrement;
  if (!Number.isSafeInteger(minimumNextBid)) {
    return { valid: false, reason: "invalid_bid_amount" };
  }
  if (input.bidAmount < minimumNextBid) {
    return { valid: false, reason: "bid_below_minimum", minimumNextBid };
  }

  return { valid: true, minimumNextBid };
}
