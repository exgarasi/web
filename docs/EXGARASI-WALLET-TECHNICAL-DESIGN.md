# EXGARASI Buyer Wallet and LIVE LELANG — technical design

**Status: design baseline; not a migration or authorization to process funds.**

## 1. Scope and explicit exclusions

Build an IDR-only Buyer balance service for top-ups and auction deposits, subject to a contracted PJP and legal/finance approval. Seller store balances and the existing `public.ledger_entries` remain separate. Do not support USD auctions through this wallet until a separate currency policy is approved.

This design does not authorize:
- holding customer funds in an EXGARASI bank account or treating a gateway merchant balance as a Buyer wallet;
- automatic withdrawal or cash-out;
- interest, yield, transfer between users, or peer-to-peer wallet transfers;
- moving forfeited funds to Seller or recognizing them as revenue;
- production DDL, live top-ups, bids, or settlement.

## 2. Ledger model

Use an immutable double-entry journal with integer IDR amounts. Each journal transaction must have at least two postings and total debits equal total credits. Never update or delete a posted journal transaction or posting. Reversals use a new compensating transaction linked to the original.

Logical entities (final names and SQL types to be confirmed during migration review):

### wallet_accounts
- `id` UUID primary key.
- `owner_user_id` nullable for platform control accounts; FK to users for customer accounts.
- `account_code` / `bucket`: customer_available, customer_locked, provider_clearing, topup_pending, refund_payable, dispute_hold, auction_order_credit, platform_forfeiture_suspense.
- `currency` fixed to IDR for v1.
- `status`, `created_at`.
- Unique account identity per owner + bucket + currency (platform accounts have explicit stable codes).

### wallet_journal_transactions
- `id`, `transaction_type`, `status`, `reference_type`, `reference_id`, unique `idempotency_key`, `reversal_of_id`, `created_at`, `posted_at`.
- Only posted transactions affect balances. Draft/pending provider events are not spendable.

### wallet_journal_entries
- `id`, `journal_transaction_id`, `account_id`, `direction` (debit/credit), positive `amount_idr`, `created_at`.
- Restrict mutation/deletion. Enforce balanced postings in a trusted database posting routine/constraint trigger.

### wallet_balance_projection
- `account_id`, `available_amount_idr` or bucket-specific projection, `updated_at`, `last_journal_transaction_id`.
- A rebuildable projection only; journal is the source of truth. Update projection in the same DB transaction that posts the journal.
- Do not expose direct write grants to application clients.

### wallet_topups and wallet_provider_events
- Top-up intent: user, amount, currency, provider, provider reference, status, expires_at, idempotency key.
- Provider event: provider event ID, payload digest, signature verification outcome, received_at, processed_at, processing result.
- Unique provider + event ID and provider + transaction reference. Store only necessary sanitized metadata; never log secrets or full payment credentials.

### wallet_holds / wallet_adjustments
- Holds reference user, amount, reason code, case ID, actor, created_at, released_at.
- Adjustments require privileged role, reason, evidence reference, and a compensating journal transaction. No direct balance editing.

## 3. Posting semantics

All postings are journal transactions. Debit/credit direction is defined by the chart of accounts; the following are conceptual flows, not final accounting advice:

| Event | Debit | Credit |
|---|---|---|
| Confirmed top-up | PJP/provider clearing | Customer available |
| Reserve auction deposit | Customer available | Customer locked |
| Release losing/cancelled deposit | Customer locked | Customer available |
| Apply winner deposit | Customer locked | Winning-order credit |
| Forfeit unpaid winner deposit | Customer locked | Platform forfeiture suspense |
| Put amount on dispute hold | Customer locked or available | Dispute hold |
| Release dispute hold | Dispute hold | Original customer bucket |
| Reverse an incorrect posted entry | Exact inverse of original postings | Exact inverse of original postings |

A licensed PJP's actual custody/settlement accounts and the legal/accounting classification of each bucket must be signed off before posting live money.

## 4. Required database transaction boundaries

### Confirm top-up
1. Verify webhook signature against raw request bytes and configured secret.
2. Validate provider, merchant account, amount, currency, status and reference against stored top-up intent.
3. Insert provider event with unique event ID; duplicate/replayed event returns the already processed result.
4. Lock the top-up intent row; verify it is pending and not expired/cancelled.
5. Post the balanced journal exactly once and update the projection.
6. Mark event and top-up processed in the same transaction.
7. Reconcile provider settlement reports separately; a successful webhook is not proof of bank settlement.

### Lock deposit and place bid
1. Authenticate session and resolve user ID server-side; never accept bidder ID from client.
2. Validate auction is LIVE using database time and lock auction row `FOR UPDATE`.
3. Validate user is eligible and the auction currency is IDR.
4. Validate bid is strictly above current price by at least the configured increment.
5. Compute the deposit from the immutable starting-price snapshot and verify the deposit row.
6. Lock the bidder's wallet projection/account row; ensure available balance covers the deposit.
7. If no deposit exists for this user+auction, post available → locked and create the unique deposit record. If it exists and is still locked, do not lock a second time.
8. Insert the bid using unique idempotency key; update current price and last bid.
9. If the accepted bid is within 180 seconds of the current end, add 180 seconds to the current end. No extension cap.
10. Commit all changes together. On any failure, no bid, lock, price change, or extension remains.

The lock order must be globally consistent (auction row, wallet account, deposit row) to reduce deadlocks. Database routine is the sole authority; UI validation is advisory only.

### Settle auction
1. Lock auction row and verify the final end time has passed according to database time.
2. Determine winner from highest valid bid; tie handling must use a deterministic server-generated sequence/timestamp rule defined in the final migration.
3. Freeze winner and final amount; transition to awaiting_payment with a 24-hour deadline.
4. Release losing bidder deposits exactly once.
5. For the winner, retain deposit lock pending payment/dispute resolution.
6. On verified winner payment, post locked deposit → winning-order credit exactly once.
7. On deadline expiry without verified payment or an approved dispute hold, post locked deposit → platform forfeiture suspense exactly once.
8. If auction is cancelled by authorized Seller/Admin action, release all deposits unless a documented fraud/dispute hold is active.
9. Run settlement in retry-safe jobs; idempotency key includes auction + user + settlement action. A scheduler retry must never double release or double forfeit.

## 5. API surface (proposed; no routes created yet)

- `GET /api/account/wallet`: current available/locked IDR projection and recent transactions.
- `GET /api/account/wallet/transactions?cursor=...`: paginated own history only.
- `POST /api/account/wallet/topups`: create top-up intent; amount and method validated server-side; never credits balance.
- `POST /api/webhooks/payments/{provider}`: verify signed event and process idempotently.
- `GET /api/auctions` / `GET /api/auctions/[auctionId]`: public auction read model with safe bid history.
- `POST /api/auctions/[auctionId]/bids`: accept only bid amount and idempotency key; bidder derived from auth.
- `POST /api/seller/auctions`: create draft with seller ownership check.
- `POST /api/admin/auctions/[auctionId]/approve`: Admin approval.
- Internal scheduled transition/settlement worker: no public caller path; verifies scheduler authentication and database state.

All write endpoints use Zod validation, CSRF/session protections consistent with current app conventions, rate limits, audit events, and server-side authorization. No route may directly insert or update wallet balance rows.

## 6. Authorization

- Buyer: read own wallet, create own top-up intent, bid as self, read own transaction/deposit details.
- Seller: create/manage own auction draft before LIVE; read own auction results; cannot write bids, deposits, or wallet records.
- Auction moderator: approve/reject/cancel auctions under explicit permission.
- Finance operator: reconcile provider events and approve documented adjustments; cannot approve own adjustment.
- Super Admin: access via audited break-glass path; cannot erase ledger history.
- Provider webhook: narrowly scoped signature-verified service path only.

RLS is defense in depth. Revoke direct INSERT/UPDATE/DELETE on wallet journals, projections, deposits and bids from anon/authenticated. Expose only specific server-authorized routines to the runtime role after validating its identity and transaction-local user context. Verify `SECURITY DEFINER` owner, fixed `search_path`, explicit grants, and caller authorization.

## 7. Security and operational controls

- Never trust browser balance, bidder ID, auction status, current price, provider status, or client timestamp.
- Integer amounts only; no floating-point arithmetic.
- Verify raw webhook signatures, timestamp tolerance, replay IDs, merchant account and exact amount/currency.
- Idempotency key required for every money-moving operation; reject same key with different payload.
- Rate limit top-ups and bids; detect velocity, multi-account abuse, seller self-bids and shill bidding.
- Use database time, transaction row locks, consistent lock order, and serializable/appropriate isolation where required.
- Alert on unbalanced journal, negative projection, orphaned lock, stuck top-up, overdue settlement, webhook signature failures, and provider reconciliation mismatch.
- Provide daily provider-vs-ledger reconciliation and an auditable dispute queue.
- Redact PII and secrets in logs. Encrypt secrets and restrict operational access.

## 8. Required test matrix

- Every deposit tier and exact boundary.
- Insufficient balance, zero/negative/fractional/overflow amount.
- Duplicate top-up request, duplicate provider webhook, altered webhook payload, wrong merchant, amount mismatch, expired top-up.
- Two simultaneous bids by same bidder; two bidders at same price; duplicate idempotency key; concurrent final-window bids.
- Bid exactly 180 seconds before close; 179.999 seconds; 180.001 seconds; repeated extension; rejected bid does not extend.
- Outbid bidder remains locked until final settlement; losing deposit released once.
- Winner pays before deadline; deposit applied once; payment webhook replay.
- Winner unpaid at deadline; forfeiture recorded once; dispute hold prevents forfeiture.
- Seller/Admin cancellation; all deposits released once.
- Admin cannot mutate journal; Buyer cannot read another wallet; Seller cannot place bid as another user; service routine rejects missing/invalid user context.
- Journal balances, projections and provider reconciliation agree after every scenario.
- Load test lock contention and deadlock retry; verify no negative balance.

## 9. Implementation order

1. Complete PJP RFI and obtain written funds-flow/legal approval.
2. Complete migration history reconciliation and independently verified backup/restore.
3. Approve final chart of accounts and schema migration.
4. Implement database posting routines and wallet projections with role tests.
5. Implement provider adapter in sandbox and webhook/reconciliation tests.
6. Implement account wallet UI and top-up intent UI (no production credit until provider approval).
7. Implement auction API, atomic bid/anti-sniping and settlement jobs.
8. Implement Buyer/Seller/Admin pages and notifications.
9. Run full E2E, concurrency, security and reconciliation suites.
10. Owner approval before production migration, payment credentials, or LIVE activation.
