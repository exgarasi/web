# EXGARASI.ID — Security Audit

**Date:** 2026-12-02  
**Scope:** application source, connected read-only advisor results, and deployment metadata. This is not a penetration test or complete live Production certification.

## Findings

| Severity | Finding | Evidence | Action/status |
|---|---|---|---|
| Critical | No application LIVE LELANG bid flow | No buyer/seller auction API, UI, atomic settlement, or order integration exists on `main`. | Keep bidding disabled until grants/RLS, atomic validation, concurrency and business settlement rules are complete. |
| Critical | Database migration history is inconsistent | 43 Supabase-managed entries vs 27 rows in application `public.schema_migrations`; backup/restore evidence could not be verified. | No migration/DDL. Reconcile full source and recovery plan first. |
| High | Role, ownership and transaction regression coverage is incomplete | Existing tests cover selected admin policies and routes, not complete Buyer/Seller/Admin, cross-store and concurrent transaction behavior. | Add fail-closed authorization and transaction tests with non-customer fixtures. |
| High | Image upload must reject extreme dimensions before storage | Signature-only checks could accept small compressed files declaring huge dimensions. | PR #43 validates PNG/JPEG/WebP headers and caps each side at 8,000 px and total at 16 MP; CI and Worker deployment succeeded. Full decode/re-encode is still open. |
| High | Persistent seller CSV import depends on pending migrations | Secure row write, image metadata and related DB functions are not deployed. | Keep write workflow unavailable until migrations are reconciled, reviewed and validated. |
| High | Seller verification multipart request lacked a body cap | The previous route parsed multipart before enforcing the 10 MB file limit, allowing oversized request bodies to consume memory. | PR #45 adds the streaming cap and maps malformed/oversized requests to 400/413; CI and Production deployment passed. |
| Medium | Payment proof and seller document image headers lacked dimension checks | Signature-only detection did not bound declared pixel dimensions. | PR #45 reuses the 8,000 px / 16 MP header checks; CI and Production deployment passed. |
| Medium | Provider/runtime configuration is not certified | Local builds cannot prove live auth, OAuth, email, payment, shipping, Hyperdrive or R2 behavior. | Run controlled health/provider checks without customer actions. |
| Medium | Database policy/performance needs workload review | Security and Health Advisors returned no lints; Performance Advisor reported 49 unused-index and 91 multiple-permissive-policy notices. | Inspect actual policies and query workload before policy/index changes; do not auto-drop or rewrite. |
| Medium | Catalog failure handling is not tested with a simulated DB outage | A DB outage could otherwise appear as a valid empty result. | PR #41 fallback is deployed; add a controlled outage regression test. |

## Controls observed

- Inspected admin routes use server-side permission guards.
- Authenticated database work uses a request-scoped transaction context.
- Checkout delegates order creation to an atomic database function; payment review writes audit events.
- Listing image upload checks signatures, file count, per-file/aggregate limits, and cleans up storage when persistence fails.
- PR #40 enforces a streamed 20 MB request-body cap before multipart parsing; its dependency patches are deployed through the existing Worker.
- PR #41 adds a read-only CSV export and limits store-member access to owner/manager/catalog roles; unauthenticated live request returned the seller-access error.
- PR #43 reads image dimensions from PNG/JPEG/WebP headers and rejects images above 8,000 px per side or 16 MP before R2 upload. Header parsing does not decode image pixels.
- PR #45 extends those header checks to payment proof and seller verification images, and adds a streamed body cap before seller verification multipart parsing. CI #1373 passed and the Worker is deployed at 100% traffic.

## Validation still required

- Buyer, seller, store member, admin, super-admin and unauthenticated access matrix, including IDOR/cross-store tests.
- Database grants/RLS inspection, migration history reconciliation, backup verification and restore evidence.
- Full image decode/re-encode and private media access checks.
- Verify size rejection on authenticated upload paths without uploading customer files.
- Live health, email/auth provider and storage checks with no customer email or data changes.
- Regression coverage for CSV API responses with representative buyer/seller/store-member identities.
- Auction policy review and atomic concurrency/idempotency tests before activating bidding.

No database policy, customer data, secret or service configuration was changed by this audit. Limited public HTTP checks passed for the homepage, catalog and database health endpoint; authenticated user journeys were not verified.
