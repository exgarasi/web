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
| GitHub validation | Passed | CI #1363: install, lint, typecheck, unit tests, Next.js build and OpenNext build. |
| Cloudflare Worker build | Passed | Existing Production build completed for `95418b9`. |
| Cloudflare deployment | Passed | Deployment for `95418b9` active at 100% traffic. |
| HTTP live health | Not verified | Workspace network could not reach site. Deployment metadata is verified independently; HTTP health/user journeys are not. |

## Not run / still required

- Full API/RLS role matrix and cross-store authorization tests.
- Checkout/payment/shipping integration and concurrency tests using isolated non-customer fixtures.
- Browser E2E coverage for Buyer, Seller and Admin.
- Auction bidding/settlement tests; no app bid flow is implemented on `main`.
- Live provider tests. No real email, payment, order, migration or customer data was used.

CI/build success for PR #40 certifies that patch and build path only; it does not certify full marketplace functionality.

