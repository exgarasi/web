# EXGARASI.ID — Release Readiness

**Assessment date:** 2026-12-07

## Current local integration checkpoint — 2026-12-07

The local combined candidate is based on `main@096a20e3f0e9bda247d39c0f581f31770a1dcc43`, with source HEAD `f8cef226ee3d1642fc6b21e7f98aded9d8080473`. It contains 22 paths relative to that base: the 10 committed Seller/Customer/readiness paths plus 12 uncommitted Admin paths. Admin adds Moderator single-item approval through `catalog.moderate`, Admin/Super Admin-only full-detail and bulk controls, plus forward migrations 0045 (Moderator role only) and 0046 (atomic completeness/audit RPC). On this exact combined tree: 275/275 tests, lint, typecheck, Next build, OpenNext Cloudflare build, and `git diff --check` pass. Wrangler 4.164.0 `npx wrangler deploy --dry-run` passes, packaging 61 asset files (13,984.84 KiB; 2,876.91 KiB gzip) and configured bindings; it exits without upload.

The candidate remains local and uncommitted beyond HEAD `f8cef226`; the 12 Admin paths are working-tree changes. It has not run remote CI and is not deployed. Production remains at the last independently verified Worker deployment, v241 at 100% traffic; this candidate is not included. Authenticated Seller/Buyer flows and real DB/R2 upload were not tested. The user decision is that Moderator may approve listings. The Admin source now preserves that role through the audited completeness RPC; Admin/Super Admin-only full-detail and bulk actions remain separate. The read-only Production role constraint excludes `moderator`, so 0045 must be reviewed/applied to a disposable schema-compatible database before runtime certification. Migration 0046 must also be executed with both SQL fixtures in that isolated database; the fixtures have not yet run because no isolated PostgreSQL target is available. No DDL was executed. Payment, finance, shipping, and fulfillment remain deferred.

## Decision

**Seller/Customer/Admin source is locally integrated but not Production-certified.** Main includes the Seller CSV Drive/partial-draft release at `096a20e3f0e9bda247d39c0f581f31770a1dcc43`; the last independently verified Production Worker is v241 at 100% traffic. The combined candidate described above is not deployed. The local application tests and builds pass, but Admin SQL migrations/fixtures and authenticated Seller/Buyer/Admin flows still require a disposable DB/R2 environment. Do not apply 0045/0046 to Production as part of this local integration.

## V1 Flow Status and Exit Evidence

| Flow | Current status | Owner | Exit evidence |
|---|---|---|---|
| Public storefront, catalog search/filter, category navigation, and product detail | Source checks pass; public responsive smoke was previously limited to fallback data without live DB bindings | Customer | Recheck live catalog data and Buyer navigation at desktop/mobile widths; verify only approved, active listings appear. |
| Customer profile and address book | Source/unit coverage; authenticated write journey not verified | Customer + Auth/Backend | Isolated Buyer session creates, edits, and removes an address; ownership and error states verified without production data. |
| Cart availability | Source patch and regression tests pass; authenticated RLS behavior not certified | Customer + DB | Disposable Buyer fixture proves visible listing stock is read without seller-only row-lock filtering, and unavailable/zero-stock behavior is correct. |
| Seller CSV to editable Draft | Source patch and unit/build gates pass; no real DB/R2 import was run on this candidate | Seller + DB/R2 | On isolated store, import mixed valid/invalid rows and Drive/local photos; valid rows become editable Draft, invalid rows show row-specific reasons, retries never duplicate after unknown result. |
| Admin/Moderator listing approval | UI/API/migrations source integrated; SQL fixtures and authenticated role flow not executed | Admin + DB | Apply 0045 then 0046 only in disposable schema-compatible DB; run both SQL fixtures, verify Moderator and Admin approvals/audit, unauthorized rejection, incomplete listing rejection, then authenticated UI test. |
| Account suspend/restore | Blocked: current status privilege/RLS and session enforcement do not form a safe end-to-end contract | Admin + Auth/DB | Narrow audited status operation, active-account checks on protected routes and DB admin helper, session invalidation, self/last-superadmin guards, and isolated negative/positive permission tests. |
| Listing suspend/restore | Not implemented; lifecycle and effects are not specified | Admin + Marketplace/DB | Agree listing vs product scope, transitions, reason/audit, cart/order/reserved-stock effects; then implement and test the full state transition. |
| One-login Seller policy | Product decision recorded; existing membership-based paths still need enforcement review | Seller + Auth/DB | Prove invitation, store membership, APIs and RPC bind actions to the intended Seller account; tests reject delegated access while preserving independent Seller login. |
| LIVE auction | Not implemented; dependent auction/deposit and cancellation rules remain open | Marketplace + DB/Payment | Approve auction/deposit/cancel/dispute rules, add atomic bid/anti-sniping contract, and pass isolated concurrency and authorization tests. |
| Payment, finance, shipping, fulfillment, tracking | Deferred by user instruction | Customer/Seller/Admin + Payment | Resume only when payment/shipping scope is reopened with provider and operational contracts. |
## Gates

| Gate | Status | Evidence / action |
|---|---|---|
| Bounded image upload security patch | Released, partial | PR #40 streamed 20 MB body cap; PR #43 enforces 8,000 px per side/16 MP header limits. CI and Worker deploy pass. Full pixel decode/re-encode remains open. |
| Payment proof and seller document upload bounds | Released, partial | PR #45 adds a seller-document streaming cap and applies header dimension limits to proof/document images. CI and Production deployment passed; authenticated upload journeys remain untested. |
| Build dependency audit | Passed for release | CI #1359 passed moderate audit with patched OpenNext/Terser/ws. |
| Catalog availability and read-only Seller CSV export | Released | PR #41 CI #1366 passed lint, typecheck, tests and both builds; live catalog and seller-access guard smoke checks passed. |
| Catalog selected-category contrast | Released, visually verified | PR #47 CI #1380 and Worker deployment passed; selected-category text is white against the dark background. |
| Access-control source and anonymous guards | Partial | Code checks Buyer ownership on payment-order reads, seller store membership on exports, and named admin permissions. Production anonymous GETs returned 401 for checkout and 403 for Seller CSV export. Authenticated cross-role/IDOR matrix remains untested. |
| Database migrations and recovery | Blocked | 43 managed entries vs 27 application-ledger rows. Backup/restore evidence is still unavailable; dashboard inspection requires a fresh sign-in. PR #39 remains draft. No migration or data write was performed. |
| LIVE LELANG | Open | Application routes and atomic bid workflow are absent; anti-sniping schema defaults do not match the agreed repeated 3-minute rule. Deposit, cancellation, non-payment and dispute policies remain undecided. |
| External services/live health | Partial | Existing Worker bindings for OAuth, email providers, Hyperdrive and R2 are present; application code configures email/password, optional Google OAuth, Resend with conditional Brevo fallback. Provider flows have not been live-tested; no email or customer transaction was sent. |
| Full marketplace release | Not ready | Resolve migration/recovery, auction, authenticated role/concurrency and provider regression gates before certification. |

## Remaining actions

1. Obtain verifiable backup/restore evidence and reconcile migration source, managed history and application ledger before proposing any DDL.
2. Complete non-customer security, authorization and concurrent stock/checkout regression coverage.
3. Add full image decode/re-encode validation, preserving the current size/dimension limits.
4. Complete authenticated upload/security regression using non-customer fixtures.
5. Implement LIVE LELANG only after policy/grant inspection and resolution of deposit, cancellation, non-payment and dispute rules.
6. Run non-delivery auth, storage and provider health checks where the current services expose safe validation modes; otherwise obtain isolated test identities without altering customer data.
