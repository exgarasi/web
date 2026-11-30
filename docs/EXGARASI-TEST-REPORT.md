# EXGARASI.ID — Test Report

**Date:** 2026-11-30
**Environment:** local isolated checkout of release source; no live service was invoked by tests.

## Results

| Check | Result | Notes |
|---|---|---|
| `npm run lint` | Passed | No warnings after cleanup. |
| `npm run typecheck` | Passed | TypeScript completed without diagnostics. |
| `npm test` | Passed (20/20) | Includes admin permission/guard, public-error/email-fallback, and CSV encoding/formula-protection tests. Sandbox runner first hit `spawn EPERM`; rerun passed. |
| `npm run build` | Passed | Next.js optimized build includes the seller CSV route. |
| `npm run cf:build` | Passed | OpenNext bundle includes the seller CSV route; tool warns Windows support is not complete and recommends WSL. |
| `npm audit --omit=dev` | 0 reported vulnerabilities | Full `npm audit --json` also reported 0 across dependency classes. |
| API/RLS role tests | Not run | Full integration matrix is not present in the repository test suite. |
| Browser E2E | Not run | No browser test runtime was configured for this checkpoint. |
| Production smoke tests | Not run | Avoided external writes and customer actions. |

## Safety and limits

No real emails, payments, orders, customer changes, migrations, deployments, or service-resource mutations were performed. An initial package-install notice differed from the completed audit output; both production-only and full audit commands reported zero vulnerabilities. Local build results do not certify runtime or release readiness.
