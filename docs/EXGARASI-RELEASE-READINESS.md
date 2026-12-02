# EXGARASI.ID — Release Readiness

**Assessment date:** 2026-12-02

## Decision

**Partial code release completed; full marketplace is not certified for operation.** PR #40–#45 merged to `main`; PR #45 (`3b67af6`) passed CI and its existing Cloudflare Worker deployment reports 100% traffic. PR #44 documentation CI #1376 and its subsequent Worker build/deployment also completed successfully. Homepage, catalog, and database-health smoke checks passed.

## Gates

| Gate | Status | Evidence / action |
|---|---|---|
| Bounded image upload security patch | Released, partial | PR #40 streamed 20 MB body cap; PR #43 enforces 8,000 px per side/16 MP header limits. CI and Worker deploy pass. Full pixel decode/re-encode remains open. |
| Payment proof and seller document upload bounds | Released, partial | PR #45 adds a seller-document streaming cap and applies header dimension limits to proof/document images. CI and Production deployment passed; authenticated upload journeys remain untested. |
| Build dependency audit | Passed for release | CI #1359 passed moderate audit with patched OpenNext/Terser/ws. |
| Catalog availability and read-only Seller CSV export | Released | PR #41 CI #1366 passed lint, typecheck, tests and both builds; live catalog and seller-access guard smoke checks passed. |
| Database migrations | Blocked | 43 managed entries vs 27 application-ledger rows; recovery evidence unavailable. PR #39 remains draft. |
| LIVE LELANG | Open | Application routes and atomic bid workflow are absent; policy decisions remain. |
| Role/transaction/E2E verification | Open | Full access matrix, concurrency and browser journeys not tested. |
| External services/live health | Partial | Database health endpoint passes. Auth, email, payment, shipping and storage journeys remain unverified; no live email/customer transaction. |
| Full marketplace release | Not ready | Resolve migration, auction, provider and regression gates before certification. |

## Remaining actions

1. Reconcile migration source, managed history and application ledger; verify backup/restore before proposing any DDL.
2. Complete non-customer security, authorization and transaction regression coverage.
3. Add full image decode/re-encode validation, preserving the current size/dimension limits.
4. Complete authenticated upload/security regression using non-customer fixtures.
5. Implement LIVE LELANG after policy/grant inspection and resolution of deposit, cancellation, non-payment and dispute rules.
6. Perform live auth, storage and provider health checks without sending customer email or making real transactions.
