/**
 * Pure validation for the EXGARASI Buyer wallet's immutable double-entry journal.
 * This module never reads or writes balances. Posting and projection updates must
 * be committed together by a trusted database transaction.
 */

export const WALLET_CURRENCY = "IDR" as const;

export type WalletAccountBucket =
  | "customer_available"
  | "customer_locked"
  | "provider_clearing"
  | "topup_pending"
  | "refund_payable"
  | "dispute_hold"
  | "auction_order_credit"
  | "platform_forfeiture_suspense";

export type WalletPosting = {
  accountId: string;
  bucket: WalletAccountBucket;
  direction: "debit" | "credit";
  amountIdr: number;
};

export type WalletJournalDraft = {
  transactionType:
    | "topup_confirmed"
    | "auction_deposit_locked"
    | "auction_deposit_released"
    | "auction_deposit_credited"
    | "auction_deposit_forfeited"
    | "dispute_hold_placed"
    | "dispute_hold_released"
    | "reversal";
  currency: typeof WALLET_CURRENCY;
  idempotencyKey: string;
  referenceType: "topup" | "auction" | "order" | "dispute" | "journal";
  referenceId: string;
  postings: WalletPosting[];
};

export type WalletJournalValidation =
  | { valid: true; debitTotal: number; creditTotal: number }
  | {
      valid: false;
      reason:
        | "unsupported_currency"
        | "invalid_idempotency_key"
        | "invalid_reference"
        | "insufficient_postings"
        | "invalid_account"
        | "invalid_amount"
        | "duplicate_account_posting"
        | "unbalanced_journal"
        | "unsafe_total";
    };

export function validateWalletJournalDraft(
  draft: WalletJournalDraft,
): WalletJournalValidation {
  if (draft.currency !== WALLET_CURRENCY) {
    return { valid: false, reason: "unsupported_currency" };
  }
  if (
    typeof draft.idempotencyKey !== "string" ||
    draft.idempotencyKey.length < 16 ||
    draft.idempotencyKey.length > 128
  ) {
    return { valid: false, reason: "invalid_idempotency_key" };
  }
  if (
    !draft.referenceId.trim() ||
    !["topup", "auction", "order", "dispute", "journal"].includes(draft.referenceType)
  ) {
    return { valid: false, reason: "invalid_reference" };
  }
  if (!Array.isArray(draft.postings) || draft.postings.length < 2) {
    return { valid: false, reason: "insufficient_postings" };
  }

  const accountKeys = new Set<string>();
  let debitTotal = 0;
  let creditTotal = 0;

  for (const posting of draft.postings) {
    if (!posting.accountId.trim() || !posting.bucket) {
      return { valid: false, reason: "invalid_account" };
    }
    if (
      !Number.isSafeInteger(posting.amountIdr) ||
      posting.amountIdr <= 0 ||
      (posting.direction !== "debit" && posting.direction !== "credit")
    ) {
      return { valid: false, reason: "invalid_amount" };
    }
    const accountKey = `${posting.accountId}:${posting.direction}`;
    if (accountKeys.has(accountKey)) {
      return { valid: false, reason: "duplicate_account_posting" };
    }
    accountKeys.add(accountKey);

    if (posting.direction === "debit") debitTotal += posting.amountIdr;
    else creditTotal += posting.amountIdr;

    if (!Number.isSafeInteger(debitTotal) || !Number.isSafeInteger(creditTotal)) {
      return { valid: false, reason: "unsafe_total" };
    }
  }

  if (debitTotal !== creditTotal) {
    return { valid: false, reason: "unbalanced_journal" };
  }

  return { valid: true, debitTotal, creditTotal };
}

/** Returns the available → locked postings for one deposit reservation. */
export function createAuctionDepositLockPostings(input: {
  availableAccountId: string;
  lockedAccountId: string;
  amountIdr: number;
}): WalletPosting[] {
  if (
    !Number.isSafeInteger(input.amountIdr) ||
    input.amountIdr <= 0 ||
    !input.availableAccountId.trim() ||
    !input.lockedAccountId.trim() ||
    input.availableAccountId === input.lockedAccountId
  ) {
    throw new RangeError("Invalid auction deposit lock parameters.");
  }

  return [
    {
      accountId: input.availableAccountId,
      bucket: "customer_available",
      direction: "debit",
      amountIdr: input.amountIdr,
    },
    {
      accountId: input.lockedAccountId,
      bucket: "customer_locked",
      direction: "credit",
      amountIdr: input.amountIdr,
    },
  ];
}

/** Returns the locked → available postings for a losing/cancelled bidder. */
export function createAuctionDepositReleasePostings(input: {
  lockedAccountId: string;
  availableAccountId: string;
  amountIdr: number;
}): WalletPosting[] {
  if (
    !Number.isSafeInteger(input.amountIdr) ||
    input.amountIdr <= 0 ||
    !input.lockedAccountId.trim() ||
    !input.availableAccountId.trim() ||
    input.lockedAccountId === input.availableAccountId
  ) {
    throw new RangeError("Invalid auction deposit release parameters.");
  }

  return [
    {
      accountId: input.lockedAccountId,
      bucket: "customer_locked",
      direction: "debit",
      amountIdr: input.amountIdr,
    },
    {
      accountId: input.availableAccountId,
      bucket: "customer_available",
      direction: "credit",
      amountIdr: input.amountIdr,
    },
  ];
}


function assertTransferAccounts(input: {
  debitAccountId: string;
  creditAccountId: string;
  amountIdr: number;
}): void {
  if (
    !Number.isSafeInteger(input.amountIdr) ||
    input.amountIdr <= 0 ||
    !input.debitAccountId.trim() ||
    !input.creditAccountId.trim() ||
    input.debitAccountId === input.creditAccountId
  ) {
    throw new RangeError("Invalid wallet transfer parameters.");
  }
}

/** Provider-cleared top-up: debit provider clearing, credit buyer available. */
export function createConfirmedTopupPostings(input: {
  providerClearingAccountId: string;
  buyerAvailableAccountId: string;
  amountIdr: number;
}): WalletPosting[] {
  assertTransferAccounts({
    debitAccountId: input.providerClearingAccountId,
    creditAccountId: input.buyerAvailableAccountId,
    amountIdr: input.amountIdr,
  });
  return [
    { accountId: input.providerClearingAccountId, bucket: "provider_clearing", direction: "debit", amountIdr: input.amountIdr },
    { accountId: input.buyerAvailableAccountId, bucket: "customer_available", direction: "credit", amountIdr: input.amountIdr },
  ];
}

/** Winning bidder's locked deposit becomes a credit against the auction order. */
export function createAuctionDepositCreditPostings(input: {
  lockedAccountId: string;
  orderCreditAccountId: string;
  amountIdr: number;
}): WalletPosting[] {
  assertTransferAccounts({
    debitAccountId: input.lockedAccountId,
    creditAccountId: input.orderCreditAccountId,
    amountIdr: input.amountIdr,
  });
  return [
    { accountId: input.lockedAccountId, bucket: "customer_locked", direction: "debit", amountIdr: input.amountIdr },
    { accountId: input.orderCreditAccountId, bucket: "auction_order_credit", direction: "credit", amountIdr: input.amountIdr },
  ];
}

/** Non-paying winner forfeiture is credited to platform suspense, never seller. */
export function createAuctionDepositForfeiturePostings(input: {
  lockedAccountId: string;
  platformSuspenseAccountId: string;
  amountIdr: number;
}): WalletPosting[] {
  assertTransferAccounts({
    debitAccountId: input.lockedAccountId,
    creditAccountId: input.platformSuspenseAccountId,
    amountIdr: input.amountIdr,
  });
  return [
    { accountId: input.lockedAccountId, bucket: "customer_locked", direction: "debit", amountIdr: input.amountIdr },
    { accountId: input.platformSuspenseAccountId, bucket: "platform_forfeiture_suspense", direction: "credit", amountIdr: input.amountIdr },
  ];
}
