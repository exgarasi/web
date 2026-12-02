# EXGARASI Auction readiness and policy gates

**Status: POLICY APPROVED; IMPLEMENTATION NOT READY — keep all Live auction actions disabled.**  
This is a source/schema audit and policy record only. No auction records or database settings were changed.

## Existing database foundation

The connected database has tables for `auctions`, `bids`, `auction_deposits`, and `auction_watchlists`.

The auction schema includes:
- Starting price, current price, minimum increment, optional reserve and buy-now price.
- Required `deposit_amount` per auction.
- Start/end timestamps and auction status.
- Bidder, deposit reference, bid amount, currency, status and idempotency key.
- Deposit payment status, provider reference, paid/released timestamps.
- Anti-sniping configuration fields.

The current database defaults for `extension_window_seconds` and `extension_duration_seconds` are **120 seconds**. The approved product rule is **180 seconds (3 minutes)** for both the qualifying window and extension duration. The schema also has `max_extensions = 10`; this conflicts with the approved repeated-extension behavior unless the cap is removed or changed through a reviewed migration. Do not alter live defaults or constraints until migration history is reconciled.

## Application gap

The canonical branch currently has no `src/app/auctions` or `src/app/api/auctions` route directories. The database tables alone do not constitute a usable or safe auction feature. A server-authoritative bid engine, wallet/ledger integration, winner settlement, scheduled status transitions, buyer UI, seller UI, admin controls, and E2E coverage remain to be built.

## Approved product rules

- Bidder must have an active account and verified email.
- A bidder must have sufficient available wallet balance for the auction deposit; the deposit is locked once per bidder per auction.
- Seller sets minimum increment and duration within Admin-configured limits; Admin approval is required before publication.
- Auction configuration becomes locked after status LIVE.
- Anti-sniping: a bid received in the final 180 seconds extends the auction by 180 seconds. The rule repeats for every qualifying bid; no fixed maximum extension is applied.
- Winner must pay within 24 hours of final close.
- Losing bidder receives the full deposit back to available balance after final settlement.
- Winner's deposit is credited toward the winning order; it is not charged twice.
- Winner who fails to pay within 24 hours forfeits the deposit to an EXGARASI penalty/forfeiture ledger bucket, not to the Seller and not as a normal user balance. Custody and accounting treatment require PJP/legal/finance approval.
- Seller/Admin cancellation releases deposits in full, subject to documented fraud/dispute holds.
- Timestamps are stored in UTC and displayed in the user's local timezone.
- Auction states: Upcoming, Live, Ended, Cancelled.

Deposit tiers and detailed wallet rules are maintained in [EXGARASI Wallet and LIVE LELANG policy](EXGARASI-WALLET-AUCTION-POLICY.md).

## Required engineering gates

1. Design an immutable, balanced wallet ledger and user balance projection; integer IDR only, no floating point.
2. Confirm Indonesian licensed PJP partner, funds flow, safeguarding, refunds, withdrawal support, and legal/accounting treatment before enabling real-money wallet operations.
3. Build top-up confirmation with verified provider events, unique external references, idempotency, and finance reconciliation. No client-side balance writes.
4. Build atomic deposit locking, release, winning-order credit, forfeiture, dispute hold, and compensating reversals. Prevent negative balances and duplicate locks.
5. Build atomic, server-authoritative bid placement with row locking, idempotency, monotonic bid amount checks, minimum increment, active/verified bidder and locked-deposit checks.
6. Implement UTC scheduler/transition logic and repeated 180-second anti-sniping exactly once per accepted qualifying bid; remove the conflicting 10-extension cap through a reviewed migration.
7. Lock auction terms once LIVE and prevent seller/admin mutation except policy-approved cancellation.
8. Add role-scoped Buyer/Seller/Admin pages, event history, notifications, payment deadline, and settlement.
9. Test simultaneous bids, duplicate idempotency keys/provider callbacks, final-three-minute bids, winner payment deadline, cancellation, dispute hold, and exact ledger balance.
10. Reconcile migration history and verify backup/restore before any DDL. Keep wallet top-up, bid routes, and LIVE activation disabled until every release gate passes.

## Release restrictions

- No migration or database write is authorized by this policy update.
- No real customer funds may be collected or moved until PJP/legal/finance approval.
- Do not treat forfeited deposits as distributable Seller funds or recognized operating revenue without approved accounting treatment.
- Keep Live auction activation disabled until owner approves the release after evidence-based testing.


## Read-only database recheck — 2026-12-02

The connected Supabase database was inspected using SELECT/catalog queries only. No rows or schema were changed.

- `auctions`, `bids`, `auction_deposits`, and `auction_watchlists` exist. The first three currently contain zero rows.
- No user wallet, wallet balance, or wallet transaction/ledger table was found.
- Existing `ledger_entries` is store finance ledger: `store_id` is NOT NULL and its references are store/sub-order/payout oriented. It is not a Buyer wallet ledger and must not be repurposed for user balances.
- `auction_deposits` already has a unique constraint on (`auction_id`, `bidder_user_id`) and an idempotency key. Its status check includes `pending`, `paid`, `locked`, `release_pending`, `released`, `forfeited`, `refunded`, `failed`, and `expired`. This is a useful auction-specific record, but does not provide wallet accounting.
- `bids` has a unique idempotency key and a foreign key to `auction_deposits`; current RLS policy only permits bidder/admin reads. No bid-placement database routine was found.
- `auction_deposits` has an owner/admin read policy; no insert/update policy was found in the current RLS policy catalog. No auction, bid, deposit, or wallet routines were found in `public`.
- Current anti-sniping defaults are 120 seconds and `max_extensions = 10`, with a check constraint requiring `extensions_used <= max_extensions`. This is incompatible with unlimited repeated 180-second extensions unless redesigned.
- Catalog role grants show `anon` and `authenticated` have table-level privileges on auction tables, but RLS policies currently restrict effective row operations. Do not rely on grants alone: future implementation must explicitly revoke unnecessary direct write privileges and expose only narrowly scoped, server-authorized routines. The existing runtime role `exgarasi_app` has no listed direct grants on these auction tables in the inspected grant view; its intended access path must be designed and verified.
- `ledger_entries` has Admin insert policy and store/admin read policy; it is not a balanced per-user double-entry wallet. No existing wallet ledger can safely be inferred from it.

### Consequence

Build a separate Buyer wallet ledger and connect auction deposits to atomic ledger operations through restricted server-side database routines. Do not mutate the existing store `ledger_entries` design to fit user wallets. The existing auction schema needs a reviewed forward-only migration for the 180-second repeated anti-sniping rule and removal of the fixed extension cap. Both changes remain blocked until the 43-managed/27-application migration history is reconciled and backup/restore readiness is verified.


## Implementation scaffolding (source-only)

- `src/lib/auction-wallet-policy.ts` contains pure, deterministic policy helpers for IDR deposit tiers, 180-second repeated anti-sniping, winner deadline, and settlement routing.
- `tests/auction-wallet-policy.test.ts` covers tier boundaries, invalid amounts, exact anti-sniping boundaries, repeated extension, all settlement outcomes, and the 24-hour deadline.
- These helpers are not an authorization boundary and do not move money or write database state. Production bid/settlement logic must revalidate inside a single database transaction using authoritative database time and row locks.
- Auctions using USD are not eligible for the Buyer wallet deposit flow until an explicit USD deposit policy, exchange-rate handling, and provider/legal review are approved. The current deposit tiers are IDR-only.
- Candidate provider review is documented in `docs/EXGARASI-PAYMENT-PARTNER-RFI.md`. Xendit's public marketplace/split-payment materials make it a sensible first discovery candidate, but do not establish stored-value wallet or auction escrow capability. No provider has been selected.
