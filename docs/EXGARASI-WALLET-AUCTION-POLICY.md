# EXGARASI Wallet and LIVE LELANG policy

**Status: OWNER-APPROVED PRODUCT POLICY — implementation and activation remain gated.**

This document records the approved wallet and auction settlement decisions. It does not authorize a database migration, movement of funds, production deployment, or activation of LIVE LELANG.

## 1. Product model

Each user account has an EXGARASI balance view with:
- **Available balance:** funds available for eligible actions.
- **Locked balance:** funds reserved for an active auction or pending settlement and unavailable for other use.
- **Transaction history:** append-only records of top-ups, locks, releases, auction credits, penalties, refunds, reversals, and administrative adjustments.

The interface may call this a wallet or saldo akun. EXGARASI must not represent itself as a licensed e-money issuer or hold customer funds outside a legally reviewed and approved funds-flow arrangement. Before real-money top-up or withdrawal is enabled, select and contract an appropriately licensed Indonesian payment service provider (PJP), confirm safeguarding/settlement arrangements, and obtain legal/compliance review. If the provider cannot support the required flow, wallet top-up and LIVE LELANG remain disabled.

## 2. Top-up and balance integrity

1. A user initiates a top-up using an enabled payment method.
2. The balance is credited only after trusted provider confirmation or documented manual reconciliation by an authorized finance/admin role.
3. Every provider event is verified, idempotent, and linked to a unique external reference.
4. Client requests must never set a balance, payment status, or provider confirmation.
5. All amounts use integer IDR minor units (rupiah integers); no floating-point arithmetic.
6. The ledger is append-only. Corrections and reversals create compensating entries; existing financial entries are never edited or deleted.
7. A database transaction must enforce available >= 0 and prevent the same funds being locked or spent twice.
8. Top-up fees, minimum/maximum amounts, provider settlement time, withdrawal support, and user-facing disclosures must be published before launch. No top-up fee or withdrawal capability is assumed by this policy.

## 3. Auction security deposit

A bidder must have sufficient available balance for the auction's fixed security deposit before placing a bid. The deposit amount is calculated from the auction's starting price and the approved tiers:

| Auction starting price | Required deposit |
|---|---:|
| Below Rp500,000 | Rp25,000 |
| Rp500,000–Rp2,000,000 | Rp50,000 |
| Above Rp2,000,000–Rp5,000,000 | Rp100,000 |
| Above Rp5,000,000–Rp10,000,000 | Rp250,000 |
| Above Rp10,000,000 | Rp500,000 |

Boundary handling is inclusive as shown: exactly Rp500,000 uses Rp50,000; exactly Rp2,000,000 uses Rp50,000; exactly Rp5,000,000 uses Rp100,000; exactly Rp10,000,000 uses Rp250,000.

The deposit is locked once per bidder per auction. It remains locked while that bidder can still participate, including after being outbid, because the bidder may bid again. It is released when the auction is finally settled if the user is not the winner. Duplicate bid requests must not create duplicate locks.

Auction terms and deposit amount are snapshotted and cannot be changed after the auction goes LIVE. A user cannot join or bid if their available balance is insufficient.

## 4. Winner and losing bidder settlement

- **Losing bidder:** release the full locked deposit back to available balance after the auction is conclusively ended and settlement is safe to run.
- **Winner who pays:** apply the locked deposit as a credit toward the winning order's payable amount. It is not charged a second time. If the winning order is cancelled or a payment is reversed, create explicit compensating ledger entries under the approved order/refund policy.
- **Winner who does not pay:** if the 24-hour payment deadline expires without a valid payment or an approved dispute hold, forfeit the locked deposit. Record it as an EXGARASI penalty/forfeiture ledger event, not as a normal user balance and not as an automatic payout to the seller. Recognition, custody, and use of forfeited funds remain subject to the PJP funds-flow design, terms, accounting treatment, and Indonesian legal review.
- **Seller or Admin cancellation:** return all bidder deposits in full unless an independently reviewed fraud finding requires a temporary hold. A seller cannot unilaterally cancel after bids have been placed.
- **Dispute or suspected abuse:** place only the relevant amount on a documented hold, with reason, actor, timestamp, case reference, and resolution. Do not silently confiscate or edit balances.

## 5. Auction rules

- Seller chooses minimum bid increment and duration within Admin-configured limits before the auction starts.
- Admin approval is required before publication.
- Auction terms are immutable once LIVE, except controlled cancellation.
- Highest valid bid at the authoritative end time wins.
- Server/database time is authoritative; store timestamps in UTC.
- A valid bid received during the final 180 seconds extends the end time by 180 seconds. The rule repeats for every qualifying bid; no fixed maximum extension is applied unless a future policy is explicitly approved.
- Winner payment deadline is 24 hours from the final auction close.
- Bid placement, deposit lock, price update, anti-sniping extension, winner selection, and settlement must be concurrency-safe and idempotent.

## 6. Admin, audit and user protection

- Admin may inspect ledger entries and issue a reason-coded adjustment through a dedicated audited operation; Admin must not directly edit or delete balance rows.
- Separate permissions are required for finance reconciliation, auction moderation, dispute resolution, and user support.
- Users can see available/locked balances, each lock's auction reference, top-up status, release, applied credit, and penalty reason.
- Notifications must explain deposit lock, outbid status, auction close, winner payment deadline, release, applied credit, and forfeiture.
- Prohibit seller shill bidding, self-bidding, bid manipulation, duplicate account abuse, and undisclosed auction cancellation.
- Publish clear terms before the user confirms participation.

## 7. Required technical design

Use a double-entry or otherwise formally balanced immutable ledger with explicit account/bucket types. Suggested logical buckets include user available, user locked, provider clearing/settlement, auction deposit clearing, winning-order credit, refund payable, dispute hold, and EXGARASI forfeiture/penalty suspense. Final chart-of-accounts and accounting treatment must be approved by finance/legal before live funds are processed.

The database must enforce:
- Atomic lock/release/consume operations with row locks or conditional updates.
- Unique idempotency keys for provider events, top-ups, locks, releases, credits, penalties, and settlement.
- No negative available or locked balance.
- Every ledger transaction balances to zero across its entries.
- Referential integrity to user, auction, bid, order, provider event, and dispute where applicable.
- Deny-by-default access; users can read only their own wallet data; privileged actions require explicit server-side role checks.
- No direct client writes to balances or ledger.
- Append-only audit trail for Admin and finance actions.

## 8. Release gates

Do not enable real-money top-up, bidding, wallet credit, or forfeiture until:
1. Indonesian PJP partner and funds-flow are selected and approved.
2. Legal/compliance and accounting review confirms wallet presentation, custody, deposit, refund, and forfeiture handling.
3. Existing auction schema and all migration histories are reconciled; backup/restore is verified.
4. A reviewed forward-only migration and permission model are approved.
5. Atomic concurrency, replay, duplicate callback, refund, dispute, and reconciliation tests pass.
6. Buyer/Seller/Admin role and IDOR tests pass.
7. Finance operational procedures, reconciliation reports, customer disclosures, and support escalation are ready.
8. Owner explicitly approves the production migration and release.

**No Production migration, SQL write, funds movement, or deployment is authorized by this document.**
