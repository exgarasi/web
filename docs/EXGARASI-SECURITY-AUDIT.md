# EXGARASI.ID — Security Audit

**Date:** 2026-11-30
**Scope:** application source and local build configuration. This is not a penetration test or operational review.

## Findings

| Severity | Finding | Evidence | Action/status |
|---|---|---|---|
| Critical | Live auction has no app/API bidding enforcement | No auction route, UI, or safe server-side bid write path was found in the source reviewed. | Keep bidding unavailable until atomic validation, role enforcement, and race tests exist. |
| High | API/role authorization coverage is incomplete | Existing tests cover selected admin access paths, not the full user/role and ownership matrix. | Add authorization and IDOR regression tests. |
| High | Selected API errors could disclose internal details | Reviewed routes returned raw error messages for unexpected failures. | Map known application errors and use generic public messages otherwise. |
| Medium | Email provider response bodies appeared in errors/logs | Source logged raw provider responses on failure. | Log safe status/code only; no real email sent. |
| Medium | External provider configuration is outside this code review | Local tests did not exercise runtime providers. | Verify using the approved internal release process. |
| Medium | Data access policy and workload review remains necessary | Local source checks cannot prove live policy behavior or query performance. | Review policies and query plans before schema/index changes. |
| Low | Baseline lint warnings | Initial lint produced warnings in app routes/views. | Cleaned and verified locally. |

## Controls observed

- Admin APIs use server-side permission guards in inspected routes.
- Authenticated database access uses a server-side request context in inspected routes.
- Payment-proof and seller-document uploads validate file size and content signatures.
- Seller CSV export is read-only, scoped to owned/member stores, uses private no-store responses, and neutralizes spreadsheet formula cells.
- Checkout delegates order creation to a database transaction function; payment review locks relevant rows and writes audit events.
- Secret values were not read, changed, or copied.

## Security validation still required

- Role and ownership matrix for unauthenticated, buyer, seller, store member, admin, and super-admin paths.
- Review seller membership semantics for inventory editing and bulk import before implementing either write path.
- Concurrency/idempotency checks for checkout, stock, payment review, and future auction bids.
- Review of database policies/function grants through approved internal controls.
- Restore and runtime-configuration verification through approved internal controls.
- Review logs for personal data and verify private media delivery/signature expiry.

No database policy was disabled, no secret was modified, and no customer data was changed.
