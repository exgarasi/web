import test from "node:test";
import assert from "node:assert/strict";
import {
  createAuctionDepositLockPostings,
  createAuctionDepositReleasePostings,
  validateWalletJournalDraft,
  type WalletJournalDraft,
} from "../src/lib/wallet-ledger";

const base: WalletJournalDraft = {
  transactionType: "auction_deposit_locked",
  currency: "IDR",
  idempotencyKey: "auction-123-buyer-456",
  referenceType: "auction",
  referenceId: "auction-123",
  postings: [
    { accountId: "available-1", bucket: "customer_available", direction: "debit", amountIdr: 50_000 },
    { accountId: "locked-1", bucket: "customer_locked", direction: "credit", amountIdr: 50_000 },
  ],
};

test("accepts a balanced integer-IDR journal", () => {
  assert.deepEqual(validateWalletJournalDraft(base), {
    valid: true,
    debitTotal: 50_000,
    creditTotal: 50_000,
  });
});

test("rejects unbalanced journals and unsupported currencies", () => {
  assert.deepEqual(validateWalletJournalDraft({
    ...base,
    postings: [...base.postings, {
      accountId: "extra",
      bucket: "customer_available",
      direction: "debit",
      amountIdr: 1,
    }],
  }), { valid: false, reason: "unbalanced_journal" });
  assert.deepEqual(validateWalletJournalDraft({ ...base, currency: "USD" as "IDR" }), {
    valid: false,
    reason: "unsupported_currency",
  });
});

test("rejects fractional, zero, negative and unsafe postings", () => {
  for (const amountIdr of [0, -1, 1.25, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) {
    const draft = {
      ...base,
      postings: base.postings.map((posting) => ({ ...posting, amountIdr })),
    };
    assert.deepEqual(validateWalletJournalDraft(draft), {
      valid: false,
      reason: "invalid_amount",
    });
  }
});

test("requires a stable idempotency key and reference", () => {
  assert.deepEqual(validateWalletJournalDraft({ ...base, idempotencyKey: "short" }), {
    valid: false,
    reason: "invalid_idempotency_key",
  });
  assert.deepEqual(validateWalletJournalDraft({ ...base, referenceId: " " }), {
    valid: false,
    reason: "invalid_reference",
  });
});

test("deposit lock and release use opposite balanced postings", () => {
  const locked = createAuctionDepositLockPostings({
    availableAccountId: "available-1",
    lockedAccountId: "locked-1",
    amountIdr: 50_000,
  });
  assert.deepEqual(locked.map(({ bucket, direction, amountIdr }) => ({
    bucket, direction, amountIdr,
  })), [
    { bucket: "customer_available", direction: "debit", amountIdr: 50_000 },
    { bucket: "customer_locked", direction: "credit", amountIdr: 50_000 },
  ]);

  const released = createAuctionDepositReleasePostings({
    lockedAccountId: "locked-1",
    availableAccountId: "available-1",
    amountIdr: 50_000,
  });
  assert.deepEqual(released.map(({ bucket, direction, amountIdr }) => ({
    bucket, direction, amountIdr,
  })), [
    { bucket: "customer_locked", direction: "debit", amountIdr: 50_000 },
    { bucket: "customer_available", direction: "credit", amountIdr: 50_000 },
  ]);
});

test("deposit posting builders reject invalid accounts and amounts", () => {
  assert.throws(() => createAuctionDepositLockPostings({
    availableAccountId: "same",
    lockedAccountId: "same",
    amountIdr: 50_000,
  }), RangeError);
  assert.throws(() => createAuctionDepositReleasePostings({
    lockedAccountId: "locked",
    availableAccountId: "available",
    amountIdr: 0,
  }), RangeError);
});


test("confirmed top-up credits available balance only after provider clearing", async () => {
  const { createConfirmedTopupPostings } = await import("../src/lib/wallet-ledger");
  const postings = createConfirmedTopupPostings({
    providerClearingAccountId: "provider",
    buyerAvailableAccountId: "buyer-available",
    amountIdr: 100_000,
  });
  assert.deepEqual(postings.map(({ bucket, direction, amountIdr }) => ({ bucket, direction, amountIdr })), [
    { bucket: "provider_clearing", direction: "debit", amountIdr: 100_000 },
    { bucket: "customer_available", direction: "credit", amountIdr: 100_000 },
  ]);
  assert.deepEqual(validateWalletJournalDraft({
    ...base, transactionType: "topup_confirmed", referenceType: "topup", referenceId: "topup-1", postings,
  }), { valid: true, debitTotal: 100_000, creditTotal: 100_000 });
});

test("winner deposit credit and non-paying forfeiture have separate destinations", async () => {
  const {
    createAuctionDepositCreditPostings,
    createAuctionDepositForfeiturePostings,
  } = await import("../src/lib/wallet-ledger");
  const credited = createAuctionDepositCreditPostings({
    lockedAccountId: "locked",
    orderCreditAccountId: "order-credit",
    amountIdr: 50_000,
  });
  assert.equal(credited[1].bucket, "auction_order_credit");
  const forfeited = createAuctionDepositForfeiturePostings({
    lockedAccountId: "locked",
    platformSuspenseAccountId: "platform-suspense",
    amountIdr: 50_000,
  });
  assert.equal(forfeited[1].bucket, "platform_forfeiture_suspense");
  assert.equal(forfeited.some((posting) => posting.bucket === "customer_available"), false);
  assert.equal(forfeited.some((posting) => posting.bucket === "seller"), false);
});
