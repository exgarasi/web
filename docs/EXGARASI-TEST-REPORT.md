# EXGARASI.ID — Test Report

**Date:** 2026-11-29  
**Source checkpoint:** `82e623a` (`Harden API errors and document marketplace readiness`).
**Environment:** local checkout of `exgarasi/web`, branch `codex/exgarasi-master-implementation`; no Production services invoked by tests.

## Results

| Check | Result | Notes |
|---|---|---|
| `npm run lint` | Passed | Final source changes; no warnings. |
| `npm run typecheck` | Passed | Final source changes. |
| `npm test` | Passed (18/18) | Includes admin permission/route guard checks and tests for public error mapping and Resend fallback. Sandbox run hit `spawn EPERM`; the local rerun passed. |
| `npm run build` | Passed | Next.js 16.4.6; generated TypeScript config was restored. Warned that nested checkout uses parent lockfile discovery. |
| `npm run cf:build` | Passed | OpenNext bundle completed. Upstream warns Windows is not fully supported and recommends WSL. |
| `npm audit --omit=dev` | 0 reported vulnerabilities | Full `npm audit --json` also reported 0 across all dependency classes. |
| API/RLS role tests | Not available / not run | No comprehensive integration suite in repository. |
| Browser E2E | Not run | No test browser/runtime configuration established. |
| Production smoke tests | Not run | Avoided external writes and customer actions. |

## Safety

No real emails, payments, orders, customer changes, migrations, deployments, or cloud resource mutations were performed. The initial install emitted a moderate vulnerability summary, but the completed production and full npm audit runs both reported zero; this difference is recorded rather than treated as a production readiness proof. Local builds do not prove Production readiness.
