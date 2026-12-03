import test from "node:test";
import assert from "node:assert/strict";
import {
  AUCTION_ANTI_SNIPE_EXTENSION_SECONDS,
  AUCTION_ANTI_SNIPE_WINDOW_SECONDS,
  getAuctionDepositAmountIdr,
  getAuctionDepositSettlement,
  getAuctionEndAfterAcceptedBid,
  getWinnerPaymentDeadlineEpochMs,
  shouldExtendAuctionForBid,
} from "../src/lib/auction-wallet-policy";

test("deposit tiers use exact approved IDR boundaries", () => {
  assert.equal(getAuctionDepositAmountIdr(1), 25_000);
  assert.equal(getAuctionDepositAmountIdr(499_999), 25_000);
  assert.equal(getAuctionDepositAmountIdr(500_000), 50_000);
  assert.equal(getAuctionDepositAmountIdr(2_000_000), 50_000);
  assert.equal(getAuctionDepositAmountIdr(2_000_001), 100_000);
  assert.equal(getAuctionDepositAmountIdr(5_000_000), 100_000);
  assert.equal(getAuctionDepositAmountIdr(5_000_001), 250_000);
  assert.equal(getAuctionDepositAmountIdr(10_000_000), 250_000);
  assert.equal(getAuctionDepositAmountIdr(10_000_001), 500_000);
});

test("deposit amount rejects invalid or non-integer prices", () => {
  for (const value of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => getAuctionDepositAmountIdr(value), RangeError);
  }
});

test("anti-sniping triggers at exactly 180 seconds and inside the window", () => {
  const end = 1_800_000;
  assert.equal(shouldExtendAuctionForBid(end, end - 180_000), true);
  assert.equal(shouldExtendAuctionForBid(end, end - 1), true);
  assert.equal(shouldExtendAuctionForBid(end, end), true);
  assert.equal(shouldExtendAuctionForBid(end, end - 180_001), false);
  assert.equal(shouldExtendAuctionForBid(end, end + 1), false);
  assert.equal(AUCTION_ANTI_SNIPE_WINDOW_SECONDS, 180);
});

test("every qualifying bid extends from the current end with no policy cap", () => {
  const end = 1_800_000;
  const first = getAuctionEndAfterAcceptedBid(end, end - 10_000);
  const second = getAuctionEndAfterAcceptedBid(first, first - 10_000);
  assert.equal(first, end + AUCTION_ANTI_SNIPE_EXTENSION_SECONDS * 1_000);
  assert.equal(second, first + AUCTION_ANTI_SNIPE_EXTENSION_SECONDS * 1_000);
});

test("non-qualifying bids do not change auction end", () => {
  const end = 1_800_000;
  assert.equal(getAuctionEndAfterAcceptedBid(end, end - 180_001), end);
  assert.equal(getAuctionEndAfterAcceptedBid(end, end + 1), end);
});

test("deposit settlement routes every outcome to the approved bucket", () => {
  assert.equal(getAuctionDepositSettlement({ auctionCancelled: false, isWinner: false, winnerPaid: false, disputeHold: false }), "release_to_available");
  assert.equal(getAuctionDepositSettlement({ auctionCancelled: true, isWinner: true, winnerPaid: false, disputeHold: false }), "release_to_available");
  assert.equal(getAuctionDepositSettlement({ auctionCancelled: false, isWinner: true, winnerPaid: true, disputeHold: false }), "credit_to_winning_order");
  assert.equal(getAuctionDepositSettlement({ auctionCancelled: false, isWinner: true, winnerPaid: false, disputeHold: false }), "forfeit_to_platform_suspense");
  assert.equal(getAuctionDepositSettlement({ auctionCancelled: false, isWinner: true, winnerPaid: false, disputeHold: true }), "hold_for_review");
});

test("winner payment deadline is exactly 24 hours after final close", () => {
  const endedAt = 1_700_000_000_000;
  assert.equal(getWinnerPaymentDeadlineEpochMs(endedAt), endedAt + 24 * 60 * 60 * 1_000);
  assert.throws(() => getWinnerPaymentDeadlineEpochMs(-1), RangeError);
});


test("bid validation enforces LIVE, IDR, seller exclusion and minimum increment", async () => {
  const { validateAuctionBid } = await import("../src/lib/auction-wallet-policy");
  const base = {
    auctionStatus: "LIVE" as const,
    auctionCurrency: "IDR",
    bidderUserId: "buyer-1",
    sellerUserId: "seller-1",
    bidAmount: 1_050_000,
    currentPrice: 1_000_000,
    minimumIncrement: 50_000,
    endsAtEpochMs: 2_000_000,
    receivedAtEpochMs: 1_900_000,
  };

  assert.deepEqual(validateAuctionBid(base), { valid: true, minimumNextBid: 1_050_000 });
  assert.deepEqual(validateAuctionBid({ ...base, auctionStatus: "DRAFT" }), { valid: false, reason: "auction_not_live" });
  assert.deepEqual(validateAuctionBid({ ...base, auctionCurrency: "USD" }), { valid: false, reason: "currency_not_supported" });
  assert.deepEqual(validateAuctionBid({ ...base, bidderUserId: "seller-1" }), { valid: false, reason: "seller_cannot_bid" });
  assert.deepEqual(validateAuctionBid({ ...base, bidAmount: 1_049_999 }), {
    valid: false,
    reason: "bid_below_minimum",
    minimumNextBid: 1_050_000,
  });
  assert.deepEqual(validateAuctionBid({ ...base, minimumIncrement: 0 }), { valid: false, reason: "invalid_minimum_increment" });
  assert.deepEqual(validateAuctionBid({ ...base, receivedAtEpochMs: 2_000_000 }), { valid: false, reason: "auction_ended" });
});
