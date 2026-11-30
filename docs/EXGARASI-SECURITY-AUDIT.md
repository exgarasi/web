# EXGARASI.ID — Security Audit

**Date:** 2026-11-29  
**Scope:** release code, read-only Supabase dev metadata, Wrangler configuration, and the local implementation branch. This is not a Production penetration test.

## Findings

| Severity | Finding | Evidence | Action/status |
|---|---|---|---|
| Critical | Live auction has no app/API bidding enforcement | No auction route, UI, or service in release source; dev RLS allows only owner/admin bid reads and has no bid insert policy. | Do not expose auction bidding until atomic server-side design, RLS/function grants and race tests exist. |
| High | Production DB and backup/restore are not auditable from connected Supabase account | Only `EXGARASI-dev` is visible; no backup evidence. | No migration or Production claim until verified. |
| High | Some route exceptions could leak internal DB/provider messages | Public JSON included raw message in selected seller verification/image endpoints. | Patched those routes to map known application errors and otherwise return generic messages. Audit scan and tests remain required. |
| Medium | Provider response bodies were included in email errors/logs | `src/lib/auth.ts` originally logged raw Resend/Brevo response strings. | Patch removes bodies and logs only status/code; no real email sent. PR #23 still open draft and overlaps this branch. |
| Medium | Runtime email, OAuth, payment and shipping credentials/configuration not verified | Only example env vars/source and config metadata were inspected; secrets were not read. | Read-only verification via existing control plane remains necessary. |
| Medium | Cloudflare account metadata reported 2FA enforcement disabled | Read-only account metadata from prior audit. | Owner should review policy; no account setting changed. |
| Medium | Performance Advisor warnings require policy/workload review | Dev reported multiple-permissive-policy and unused-index hints; Security/Health Advisor returned no lint. | No policy/index changes made. |
| Low | Lint warnings in baseline | 11 baseline warnings. | Locally cleaned; rerun result in test report. |

## Controls observed

- Admin APIs use `getAdminAccess` / `createAdminRoute` guards in the inspected routes.
- Authenticated DB access is routed through `withAuthenticatedDb` for inspected operations.
- Payment proof and seller verification documents use private object-storage helper paths; uploads validate size and file signatures.
- Checkout delegates order creation to `create_order_from_cart`; payment review locks order/payment/proof rows and records audit events.
- Wrangler binds the existing Hyperdrive and R2 bucket; no resource changes were made.
- `.env` values/secrets were not read, changed, or copied.

## Security validation still required

- API integration matrix: unauthenticated, buyer, unrelated seller, store member, admin, super-admin; verify IDOR and deny-by-default.
- Concurrency and idempotency tests for checkout, stock, payment review, and future auction bids.
- Supabase Production RLS/function grants/storage policies review, after read-only access is available.
- Restore test and secret/domain configuration verification without disclosing values.
- Review error logs for PII and verify private R2 access/signature expiry.

No RLS was disabled, no secret was modified, and no customer data was changed.
