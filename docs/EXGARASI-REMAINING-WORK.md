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
- Added unit tests for inventory-adjustment validation and fulfillment state transitions. Latest CI run #906 passed on commit `63cb836f7f3e06b1c31d1e903610d234e2a09a7a`: install, lint, typecheck, unit tests, Next.js build, and Cloudflare OpenNext build. No production data was used for these tests.
- Database client is now reused per Cloudflare Worker isolate instead of creating an unclosed Postgres.js pool for every request; failed initialization closes its client.
- Better Auth trusted/allowed origins are restricted to `exgarasi.id` and `www.exgarasi.id`; old `workers.dev` Preview origins were removed.
- Seller partnership CTAs now state the invite-only program instead of directing prospective sellers to open buyer sign-up.
- Custom migration runner fails closed when Supabase managed migration history exists or the application ledger references source files missing from the checkout.
- Historical migrations 0016–0021 recovered to `database/archive/managed-history/` for audit only; migration 0000 remains missing. Migration 0036 drafted to revoke runtime execution on legacy public seller-application and bulk-listing RPCs after dependency review.
- Added database reconciliation, auction readiness, Production runtime audit, and Buyer/Seller/Admin E2E test-plan documents.

## Incomplete — implementation required

| Workstream | Current state | Completion criteria |
|---|---|---|
| Persistent seller CSV import | Preview/export only. PR #9 has a proposed commit route, but it fetches seller-supplied URLs before proving store authorization and has insufficient aggregate/body-size and DNS/IP controls. | Replace external URL fetching with a controlled media-upload/reference flow; authorize store before any media operation; enforce request, row, image-count, per-image and aggregate limits; validate actual image bytes; preserve the existing R2 binding; remove hardcoded `diecast` product type; make row writes and media cleanup consistent; verify SKU uniqueness, moderation and role checks. Add security and failure-path tests before enabling commit. |
| Seller fulfillment and shipping | Seller orders page, API, validation, manual tracking updates, buyer tracking display, and migration 0035 source are implemented on PR #27. Not active or runtime-certified because migrations 0035/0036 have not been applied. | Reconcile migration histories, review/apply migrations 0035/0036 with approval, run role/transition/concurrency tests, then certify buyer-visible tracking. |
| Live Auction | Database tables exist; canonical branch has no auction UI/API routes. Existing anti-sniping defaults are 120 seconds, not the agreed 180 seconds. | Follow `docs/EXGARASI-AUCTION-READINESS.md`; approve deposit/refund/forfeiture/cancellation policies, implement the atomic bidding and settlement flow, and test concurrency before enabling LIVE. |
| Buyer/Seller/Admin end-to-end tests | Unit validation tests and source flows exist; no full browser journey against the live database is certified. | Follow `docs/EXGARASI-E2E-TEST-PLAN.md` with owner-approved test accounts and controlled orders. Include IDOR, role-boundary and negative authorization cases. |
| Database migration reconciliation | Managed history 35 vs app ledger 27. Sources 0016–0021 recovered to archive; original 0000 source remains missing; 0034 absent from app ledger. Live `app_review_seller_verification` differs from 0015; legacy seller application and bulk listing RPCs remain executable by `exgarasi_app`. | Complete source recovery for 0000, verify the exact effect of every managed migration, reconcile live function/grant drift, then apply reviewed forward-only corrections. Never replay old migrations or edit ledgers blindly. |
| Production runtime certification | Worker version 168 (2026-11-29) active; Hyperdrive targets project `EXGARASI-dev` with role `exgarasi_app`. Cloudflare Observability reports 0 active issues; 20 historical `exgarasi-preview` events on 2026-11-28, but no active Worker script with that name. Live health HTTP request and role-based E2E remain unverified. | Follow `docs/EXGARASI-PRODUCTION-RUNTIME-AUDIT.md`; confirm the intended DB identity, reconcile migrations, obtain release approval, deploy, then verify live health and controlled E2E. |

## Explicit safety gates

- Keep existing infrastructure only; do not create Preview/Dev projects, Supabase branches, new services or paid resources.
- Do not run migrations while migration history and live schema/function drift remain unresolved.
- Do not enable CSV writes until media ingestion, database write permissions, moderation and rollback safeguards are implemented and tested.
- Do not enable LIVE auctions until all deposit/refund/forfeiture/cancellation rules are approved and implemented.
- Do not claim end-to-end or Production readiness based on CI alone.
- No merge, deployment, production data change, real payment, or customer email without explicit owner authorization.
- No additional paid service or infrastructure without owner approval.
