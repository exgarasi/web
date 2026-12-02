# EXGARASI.ID — Test Report

**Date:** 2026-12-02  
**Scope:** local working copy and PR #40 CI/Cloudflare release evidence. No live customer action was performed.

## Local checks

| Check | Result | Notes |
|---|---|---|
| `npm run lint` | Passed | Exit 0, no warnings. |
| `npm run typecheck` | Passed | Exit 0, no diagnostics. |
| Unit tests | Passed (23/23) | Seven test files passed when run individually. Combined `npm test` hit Windows sandbox `spawn EPERM`; individual `npx tsx <test-file>` runs passed. |
| `npm run build` | Passed | Exit 0; seller CSV export route compiled. Requires process-spawn permission for Next workers. |
| `npm run cf:build` | Passed | Exit 0; OpenNext bundle generated. Windows compatibility warning recommends WSL. This local checkout uses OpenNext 1.20.17; PR #40 CI/build used patched 1.20.19. |

## Merged PR #40 and Production evidence

| Check | Result | Evidence |
|---|---|---|
| `npm audit --audit-level=moderate` | Passed | CI #1359, pinned OpenNext 1.20.19, Terser 5.51.3 and ws 8.23.0. |
| GitHub validation | Passed | CI #1363 validated PR #40; CI #1366 validated PR #41 through install, lint, typecheck, unit tests, Next.js build and OpenNext build. |
| Cloudflare Worker build | Passed | Existing Production build completed for `f2ac6dab`; the first automatic trigger was cancelled, then the known-good Worker Build configuration succeeded. |
| Cloudflare deployment | Passed | Deployment for `f2ac6dab` is active at 100% traffic. |
| HTTP smoke check | Passed, limited | Browser loaded homepage/catalog; `/api/health/db` returned PostgreSQL connected; unauthenticated seller export returned access error. No login or transaction attempted. |

## Not run / still required

- Full API/RLS role matrix and cross-store authorization tests.
- Checkout/payment/shipping integration and concurrency tests using isolated non-customer fixtures.
- Browser E2E coverage for Buyer, Seller and Admin.
- Auction bidding/settlement tests; no app bid flow is implemented on `main`.
- Live provider tests. No real email, payment, order, migration or customer data was used.

CI/build success for PR #40/#41 certifies those code patches and build path only; it does not certify full marketplace functionality.

