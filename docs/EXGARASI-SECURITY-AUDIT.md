# EXGARASI.ID — Security Audit

**Date:** 2026-12-01
**Scope:** application source and build configuration. This is not a penetration test or live Production certification.

## Findings

| Severity | Finding | Evidence | Action/status |
|---|---|---|---|
| Critical | Live auction has no application bidding flow | No buyer/seller auction route or server-side bid settlement path exists on the canonical branch. | Keep auction actions disabled until atomic bidding, settlement, policy decisions, and concurrency tests are complete. |
| High | Database change history needs reconciliation | Repository records and the connected database do not yet provide a verified single source of truth for safe forward changes. | Do not apply migrations until history, source, recovery, and forward-only changes are independently verified. |
| High | Listing image request size was checked after multipart parsing | An early header check did not enforce the streamed body limit before parsing. | PR #40 applies the bounded parser before multipart parsing; local tests and CI passed. Full image decode/dimension validation and owner review remain open. |
| High | Authorization and transaction regression coverage is incomplete | Tests cover selected guards, not every role, ownership, and concurrent transaction boundary. | Add deny-by-default, IDOR, stock, payment, and future auction concurrency coverage. |
| Medium | External service behavior is not certified by local builds | Local tests do not prove live authentication, storage, email, payment, or health-check behavior. | Verify through the approved operational release process without customer actions. |

## Controls observed

- Inspected administrative routes apply server-side access checks.
- Authenticated application database work runs within a request-scoped transaction context.
- Payment evidence and seller verification documents use private storage flows.
- Checkout uses an atomic database function; payment review records audit events.
- Seller image uploads validate file signatures, enforce per-file and aggregate file limits, and clean up stored objects when database insertion fails.
- PR #40 applies the bounded request-body parser and pins patched build dependencies; CI #1362 passed. The dependency audit passed in CI #1359 with the same pinned lockfile.

## Security validation still required

- Complete buyer, seller, store-member, administrator, and unauthenticated authorization tests.
- Verify database recovery and migration history before any schema operation.
- Add full image decoding and dimension limits before accepting listing photos.
- Run controlled role and transaction regression tests before release.

No customer data, database policy, secret, or service configuration was changed by this security review.
