# EXGARASI.ID — Remaining Work Register

**Updated:** 2026-11-30  
**Canonical integration:** PR #27 — `release/main-consolidated-2026-11-30`  
**Current head:** `ed5c127f7b3c7312d51e54d8095fd172410686ef`

This register distinguishes source/build completion from live Production certification. The canonical branch is source-only until the owner-authorized release procedure is completed.

## Completed on the canonical branch

- Marketplace release candidate and reviewed security fixes consolidated into PR #27.
- Buyer profile and address book included; seller self-service application excluded to preserve the invite-only Partner Seller model.
- API public-error handling, email-provider response redaction, seller-document and payment-proof storage error handling.
- Seller CSV validation/preview and store-scoped CSV export; spreadsheet formula injection protection.
- Admin RBAC and selected access-policy regression tests.
- CI run #855 passed: dependency install, lint, typecheck, 23 unit tests, Next.js build, and Cloudflare OpenNext build.

## Incomplete — implementation required

| Workstream | Current state | Completion criteria |
|---|---|---|
| Persistent seller CSV import | Preview/export only. PR #9 contains a proposed write path but is not safe to integrate as-is. | Resolve media-fetch SSRF, DNS rebinding, bounded streaming/aggregate upload limits, R2 binding preservation, category/product-type handling, transaction/partial-failure behavior, seller permissions, SKU uniqueness, moderation, and DB function availability. Add tests before enabling the write button. |
| Seller inventory and order operations | Core listing/checkout/order source exists; full seller-side inventory and fulfillment workflow is not certified. | Implement scoped stock updates and seller order lifecycle with audit trail, authorization tests, and concurrency/idempotency tests. |
| Live Auction | No complete application bidding flow is present. | Implement server-authoritative atomic bids, minimum increment, auction time windows, repeated 3-minute anti-sniping, single winner, 24-hour payment deadline, audit trail, and explicit deposit/refund/default/cancellation policies. Keep LIVE bidding disabled until all policy and schema gates pass. |
| Buyer/Seller/Admin end-to-end tests | CI unit tests pass, but no full browser/API role matrix exists. | Test unauthenticated, buyer, seller-owner, store member, other seller, admin, and super-admin across profile, catalog, checkout, proof, verification, review, inventory, and order routes. Include IDOR and negative authorization cases. |
| Database migration reconciliation | Live migration histories and checked-in source are known to diverge. | Reconcile managed migration history, `public.schema_migrations`, live functions/policies/grants, and source migrations. Produce a reviewed forward-only reconciliation plan; never blindly replay migrations. |
| Production runtime certification | Build success does not prove external services, live DB behavior, or deployed Worker health. | Verify the existing Production Worker, its existing Hyperdrive/R2 bindings, auth/email/payment flows, and read-only health checks; use non-customer test fixtures and avoid real payments/emails. |

## Explicit safety gates

- Keep the existing Production infrastructure as the only target; do not create Preview/Dev projects or new services.
- Do not run schema migrations while migration history and live schema/function drift remain unresolved.
- Do not enable seller CSV writes until the R2 and database safeguards above are implemented and tested.
- Do not enable LIVE auctions until deposit/refund/forfeiture/cancellation policy is fully specified.
- Do not claim end-to-end or Production readiness based on CI alone.
- No extra paid service or infrastructure may be introduced without owner approval.
