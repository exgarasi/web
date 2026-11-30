# EXGARASI.ID — Remaining Work Register

**Updated:** 2026-11-30  
**Canonical integration:** PR #27 — `release/main-consolidated-2026-11-30`

This register distinguishes source/build completion from live runtime certification. The canonical branch is source-only until an owner-authorized release procedure is completed.

## Completed on the canonical branch

- Marketplace release candidate and reviewed security fixes consolidated into PR #27.
- Buyer profile and address book included; seller self-service application excluded to preserve the invite-only Partner Seller model.
- API public-error handling and redaction of upstream storage/email response bodies.
- Seller-document and payment-proof storage error handling hardened.
- Seller CSV validation/preview and store-scoped CSV export; spreadsheet formula-injection protection.
- Admin RBAC and selected access-policy regression tests.
- Seller image upload endpoint caps each image at 8 MB and each batch at 20 MB, validates image signatures, and cleans up uploaded R2 objects if database insertion fails.
- Seller inventory adjustment endpoint and dashboard controls added. Access is restricted to store owners, admins, and owner/manager/catalog/fulfillment members; every adjustment uses the existing database function that protects reserved stock and records a stock movement.
- Seller fulfillment and shipment/tracking source implementation added: seller orders page, role-scoped API, strict one-way status validation, paid-order enforcement, atomic database function draft, shipment record, tracking event, and audit log. Buyer order detail now displays seller shipment/tracking events. The database function is in migration 0035 and is not active until migration reconciliation and an approved release.
- Added unit tests for inventory-adjustment validation and fulfillment state transitions. The latest CI result must still pass on the current head; no production data was used for these tests.
- Custom migration runner fails closed when Supabase managed migration history exists or the application ledger references source files missing from the checkout.
- CI run #855 passed on an earlier code head: dependency install, lint, typecheck, 23 unit tests, Next.js build, and Cloudflare OpenNext build. Commits made after that run still require a fresh CI result.

## Incomplete — implementation required

| Workstream | Current state | Completion criteria |
|---|---|---|
| Persistent seller CSV import | Preview/export only. PR #9 has a proposed commit route, but it fetches seller-supplied URLs before proving store authorization and has insufficient aggregate/body-size and DNS/IP controls. | Replace external URL fetching with a controlled media-upload/reference flow; authorize store before any media operation; enforce request, row, image-count, per-image and aggregate limits; validate actual image bytes; preserve the existing R2 binding; remove hardcoded `diecast` product type; make row writes and media cleanup consistent; verify SKU uniqueness, moderation and role checks. Add security and failure-path tests before enabling commit. |
| Seller fulfillment and shipping | Seller orders page, API, validation and migration 0035 source are implemented on PR #27. Not active or runtime-certified because migration 0035 has not been applied. | Reconcile migration histories, review/apply migration 0035 with approval, run role/transition/concurrency tests, then certify buyer-visible tracking. |
| Live Auction | Database tables exist; canonical branch has no auction UI/API routes. Existing anti-sniping defaults are 120 seconds, not the agreed 180 seconds. | Follow `docs/EXGARASI-AUCTION-READINESS.md`; approve deposit/refund/forfeiture/cancellation policies, implement the atomic bidding and settlement flow, and test concurrency before enabling LIVE. |
| Buyer/Seller/Admin end-to-end tests | Unit validation tests and source flows exist; no full browser journey against the live database is certified. | Follow `docs/EXGARASI-E2E-TEST-PLAN.md` with owner-approved test accounts and controlled orders. Include IDOR, role-boundary and negative authorization cases. |
| Database migration reconciliation | Supabase managed history contains 35 entries while `public.schema_migrations` contains 27. Several migration names/files and live function definitions differ from the checked-in source. | Reconcile managed history, app ledger, checked-in migrations, live functions/policies/grants and category state. Produce a reviewed forward-only reconciliation plan. Never replay migrations or edit already-applied migration history blindly. |
| Production runtime certification | Worker `exgarasi` is active on Production; latest observed deployed version is 168 (2026-11-29). Hyperdrive points to Supabase project `EXGARASI-dev` and role `exgarasi_app`. Live health HTTP request and role-based E2E are not yet verified. | Follow `docs/EXGARASI-PRODUCTION-RUNTIME-AUDIT.md`; confirm the intended DB identity, reconcile migrations, pass CI, obtain release approval, deploy, then verify live health and controlled E2E. |

## Explicit safety gates

- Keep existing infrastructure only; do not create Preview/Dev projects, Supabase branches, new services or paid resources.
- Do not run migrations while migration history and live schema/function drift remain unresolved.
- Do not enable CSV writes until media ingestion, database write permissions, moderation and rollback safeguards are implemented and tested.
- Do not enable LIVE auctions until all deposit/refund/forfeiture/cancellation rules are approved and implemented.
- Do not claim end-to-end or Production readiness based on CI alone.
- No merge, deployment, production data change, real payment, or customer email without explicit owner authorization.
- No additional paid service or infrastructure without owner approval.
