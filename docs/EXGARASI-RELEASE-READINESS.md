# EXGARASI.ID — Release Readiness

**Assessment date:** 2026-12-02

## Decision

**Partial code release completed; full marketplace is not certified for operation.** PR #40–#47 are merged to `main`. The latest production change, PR #47 (`fc5821e`), fixes selected catalog category text contrast; CI #1380 passed and the existing Cloudflare Worker deployment is active at 100% traffic. The fix was verified on `exgarasi.id/catalog`: selected category text renders white on the dark background. Homepage/catalog and database-health smoke checks have passed.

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
