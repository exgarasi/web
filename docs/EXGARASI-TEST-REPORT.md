# EXGARASI.ID — Test Report

**Date:** 2026-12-02  
**Scope:** local working copy and PR #40–#45 CI/Cloudflare release evidence. No live seller upload or transaction was performed.

## Local checks

| Check | Result | Notes |
|---|---|---|
| `npm run lint` | Passed | Exit 0, no warnings. |
| `npm run typecheck` | Passed | Exit 0, no diagnostics. |
| Unit tests | Passed (26/26) | Full `npm test` suite passed after allowing the Windows Node runner to spawn its test workers. |
| `npm run build` | Passed | Exit 0; seller CSV export route compiled. Requires process-spawn permission for Next workers. |
| `npm run cf:build` | Passed | Exit 0; OpenNext bundle generated. Windows compatibility warning recommends WSL. This local checkout uses OpenNext 1.20.17; PR #40 CI/build used patched 1.20.19. |

## Merged PR #40 and Production evidence

| Check | Result | Evidence |
|---|---|---|
| `npm audit --audit-level=moderate` | Passed | CI #1359, pinned OpenNext 1.20.19, Terser 5.51.3 and ws 8.23.0. |
| GitHub validation | Passed | CI #1363 (PR #40), #1366 (PR #41), #1368 (PR #42), and #1370 (PR #43) passed their configured checks. |
| Cloudflare Worker build | Passed | Build `e5705255` completed for Production commit `3b67af6`. |
| Cloudflare deployment | Passed | Deployment `42835c3d`, Worker version `3a8247a2`, active at 100% traffic. |
| PR #44 / #45 | Merged and released | PR #45 CI #1373 passed; PR #44 CI #1376 passed and was merged. Documentation build `efa6066e` succeeded; deployment `38cdaca9` runs Worker version `a3e6af5a` at 100% traffic. |
| HTTP smoke check | Passed, limited | Browser loaded homepage/catalog; `/api/health/db` returned PostgreSQL connected; unauthenticated seller export returned access error. No login or transaction attempted. |

## Not run / still required

- Full API/RLS role matrix and cross-store authorization tests.
- Checkout/payment/shipping integration and concurrency tests using isolated non-customer fixtures.
- Browser E2E coverage for Buyer, Seller and Admin.
- Auction bidding/settlement tests; no app bid flow is implemented on `main`.
- Live provider tests. No real email, payment, order, migration or customer data was used.
- Live seller image upload was not attempted; no customer media or listing data was changed.
- Payment proof and seller verification uploads were not exercised against Production; no customer files were uploaded.

CI/build success for PR #40–#45 certifies those code patches and build path only; it does not certify full marketplace functionality or full image pixel decoding. The PR #44 documentation-only deployment did not alter application behavior.
