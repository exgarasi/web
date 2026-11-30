# EXGARASI.ID — Security Audit

**Date:** 2026-11-29  
**Scope:** release code, read-only non-Production database metadata, Wrangler configuration, and the local implementation branch. This is not a Production penetration test.

## Findings

| Severity | Finding | Evidence | Action/status |
|---|---|---|---|
| Critical | Live auction has no app/API bidding enforcement | No auction route, UI, or safe server-side bid write path was found in the source reviewed. | Do not expose auction bidding until atomic server-side design, RLS/function grants and race tests exist. |
| High | Production database and backup/restore were not part of this audit | Production access and restore evidence were outside the connected audit scope. | No migration or Production claim until the owner verifies them. |
| High | Some route exceptions could leak internal DB/provider messages | Public JSON included raw message in selected seller verification/image endpoints. | Patched those routes to map known application errors and otherwise return generic messages. Audit scan and tests remain required. |
| Medium | Provider response bodies were included in email errors/logs | `src/lib/auth.ts` originally logged raw Resend/Brevo response strings. | Patch removes bodies and logs only status/code; no real email sent. PR #23 still open draft and overlaps this branch. |
| Medium | Runtime email, OAuth, payment and shipping credentials/configuration not verified | Only example env vars/source and config metadata were inspected; secrets were not read. | Read-only verification via existing control plane remains necessary. |
| Medium | Account-level access controls require release review | Account-level security settings were not changed during this work. | Owner should verify current access controls before release. |
| Medium | Database performance hints require policy/workload review | Performance Advisor returned hints requiring workload review; Security/Health Advisor returned no lint. | No policy/index changes made. |
| Low | Lint warnings in baseline | 11 baseline warnings. | Locally cleaned; rerun result in test report. |

## Controls observed

- Admin APIs use `getAdminAccess` / `createAdminRoute` guards in the inspected routes.
- Authenticated DB access is routed through `withAuthenticatedDb` for inspected operations.
- Payment proof and seller verification documents use private object-storage helper paths; uploads validate size and file signatures.
- Checkout delegates order creation to `create_order_from_cart`; payment review locks order/payment/proof rows and records audit events.
- Wrangler references existing database and object-storage integrations; no resource changes were made.
- `.env` values/secrets were not read, changed, or copied.

## Security validation still required

- API integration matrix: unauthenticated, buyer, unrelated seller, store member, admin, super-admin; verify IDOR and deny-by-default.
- Concurrency and idempotency tests for checkout, stock, payment review, and future auction bids.
- Supabase Production RLS/function grants/storage policies review, after read-only access is available.
- Restore test and runtime configuration verification without disclosing values.
- Review error logs for PII and verify private media access/signature expiry.

No RLS was disabled, no secret was modified, and no customer data was changed.
