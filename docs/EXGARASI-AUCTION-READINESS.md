# EXGARASI Auction readiness and policy gates

**Status: NOT READY — keep all Live auction actions disabled.**  
This is a source/schema audit only. No auction records or database settings were changed.

## Existing database foundation

The connected database has tables for `auctions`, `bids`, `auction_deposits`, and `auction_watchlists`.

The auction schema includes:
- Starting price, current price, minimum increment, optional reserve and buy-now price.
- Required `deposit_amount` per auction.
- Start/end timestamps and auction status.
- Bidder, deposit reference, bid amount, currency, status and idempotency key.
- Deposit payment status, provider reference, paid/released timestamps.
- Anti-sniping configuration fields.

The current database defaults for `extension_window_seconds` and `extension_duration_seconds` are **120 seconds**, while the agreed target is **3 minutes (180 seconds)**. The schema also has `max_extensions = 10`. Do not change live defaults until migration history is reconciled and the complete bidding flow is reviewed.

## Application gap

The canonical branch currently has no `src/app/auctions` or `src/app/api/auctions` route directories. The database tables alone do not constitute a usable or safe auction feature. A server-authoritative bid engine, deposit lifecycle, winner settlement, scheduled status transitions, buyer UI, seller UI, admin controls, and E2E coverage remain to be built.

## Rules already established

- Bidder must have an active account and verified email.
- A valid deposit is required for each auction.
- Seller sets minimum increment and duration; Admin defines allowed minimum/maximum duration.
- Auction configuration becomes locked after status LIVE.
- Anti-sniping: a bid in the final 3 minutes extends the auction by 3 minutes.
- Winner must pay within 24 hours.
- Timestamps are stored in UTC and displayed in the user's local timezone.
- Auction states: Upcoming, Live, Ended, Cancelled.

## Decisions still required before implementation can be activated

| Policy | Decision required |
|---|---|
| Deposit amount | Exact amount or formula, currency, and who may configure it |
| Losing bidder | When and how the deposit is released after being outbid or after auction end |
| Winner deposit | Whether it is credited to the winning purchase or refunded after payment |
| Winner non-payment | Forfeiture amount/recipient, grace period, and account consequences |
| Seller cancellation | Whether allowed after bids, required evidence, and deposit/refund treatment |
| Admin cancellation | Authorized roles, reasons, audit trail, and deposit release timing |
| Payment deadline | Exact 24-hour deadline timezone/clock behavior and dispute exception |
| Payment method | Manual bank transfer/QRIS process, reconciliation, proof review, and failed payment handling |

## Required engineering gates

1. Build atomic, server-authoritative bid placement with row locking, idempotency, monotonic bid amount checks, minimum increment, active/verified bidder and paid-deposit checks.
2. Implement deposit payment confirmation, release, winner credit/refund, and forfeiture using auditable ledger entries; never accept client-side deposit or winner state.
3. Implement UTC scheduler/transition logic and 180-second anti-sniping exactly once per accepted bid, with race/concurrency tests.
4. Lock auction terms once LIVE and prevent seller/admin mutation except policy-approved cancellation.
5. Add role-scoped Buyer/Seller/Admin pages, event history, notifications and settlement.
6. Test simultaneous bids, duplicate idempotency keys, final-three-minute bids, winner payment deadline, cancellation and deposit accounting.
7. Reconcile migration history before any auction migration. Keep feature flags and server routes disabled until all policies are approved and tests pass.

No deposit amount, refund timing, forfeiture rule, or cancellation behavior may be invented by implementation. Keep Live auction activation disabled.
