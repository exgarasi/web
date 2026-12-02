# EXGARASI.ID — Test Report

**Date:** 2026-12-01
**Environment:** local isolated checkout of release source; no live service was invoked by tests.

## Results

| Check | Result | Notes |
|---|---|---|
| `npm run lint` | Passed | No warnings after cleanup. |
| `npm run typecheck` | Passed | TypeScript completed without diagnostics. |
| `npm test` | Passed (23/23) | Includes admin permission/guard, error privacy, CSV encoding/formula protection, and multipart size-limit tests. Sandbox runner first hit `spawn EPERM`; rerun passed. |
| `npm run build` | Passed | Next.js optimized build includes the seller CSV route. |
| `npm run cf:build` | Passed | OpenNext build includes the bounded listing upload route; tool warns Windows support is not complete and recommends WSL. |
| `npm audit --audit-level=moderate` | Passed in CI #1359 | Verified against the same patched OpenNext/Terser/`ws` dependency lockfile used by PR #40. |
| GitHub CI | Passed (run #1362) | PR #40 passed install, lint, typecheck, unit tests, Next.js build, and OpenNext build with pinned security fixes. |
| Browser E2E | Not run | No browser test runtime was configured for this checkpoint. |
| Production smoke tests | Not run | Avoided external writes and customer actions. |

## Safety and limits

These checks did not send real emails, create payments/orders, alter customer data, or run migrations. GitHub CI does not certify the live runtime; Cloudflare Production deployment is verified separately after merge.
