# EXGARASI — Production deployment runbook

## Production topology

EXGARASI uses one production application stack; do not create a separate Supabase project or Preview/Dev environment for this deployment.

- GitHub repository: `exgarasi/web`; production source branch: `main`.
- Application: Next.js App Router on the Cloudflare Worker `exgarasi`, built with OpenNext.
- Database: the existing Supabase PostgreSQL project `yttwrhnbbbcnbvvkukdz` (PostgreSQL 17, ap-southeast-1), reached through Cloudflare Hyperdrive.
- Runtime database role: `exgarasi_app`; application database access is server-side only.
- Media: Cloudflare R2 bucket `exgarasi-media`, served through `media.exgarasi.id`.
- Customer portal: `https://exgarasi.id`; canonical alias: `https://www.exgarasi.id`.
- Seller and Admin portals are intended to use `seller.exgarasi.id` and `admin.exgarasi.id`. As of the latest infrastructure check, those two hostnames are not yet attached as Worker custom domains.

Do not create another Supabase project, replace the existing Hyperdrive binding, or change Production credentials as part of routine feature work.

## Production deployment path

Cloudflare Workers Builds tracks `main` and automatically deploys successful builds. Merging a pull request into `main` is therefore a Production release action. Do not merge a Draft or a pull request with failed CI or unresolved release gates.

The repository CI workflow runs:
- npm audit
- ESLint
- TypeScript typecheck
- unit tests (`npm test`)
- Next.js production build
- OpenNext Cloudflare build

A green CI run proves these automated checks only. It does not prove browser E2E journeys, provider webhooks, payment settlement, shipping integration, backup recovery, or operational readiness.

After an approved merge, verify the Cloudflare deployment version and run authenticated smoke tests against the live Customer, Seller and Admin journeys before announcing release. Never claim a deployment succeeded until Cloudflare reports the new version and live smoke tests pass.

## Existing Worker bindings and secrets

The current Worker configuration includes:
- `HYPERDRIVE` (existing database connection)
- `EXGARASI_MEDIA` (R2 bucket `exgarasi-media`)
- `AUTH_SECRET`
- `RESEND_API_KEY`
- `BREVO_API_KEY`
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `SUPABASE_SERVICE_ROLE_KEY`
- `EMAIL_FROM`, `R2_PUBLIC_BASE_URL`, and image-host allowlist variables

Only the presence/name of bindings has been checked; secret values must never be displayed or copied into source control. Email delivery is configured to use Resend with Brevo fallback only for quota/rate-limit failures; verify both providers with a controlled delivery test.

The current Worker binding inventory did not show payment-provider or shipping-provider credentials. Do not accept real payments or promise carrier booking/tracking until the chosen providers, credentials, signed webhook endpoints and failure handling are configured and tested.

## Database migrations and ledger safety

The existing Supabase managed migration history currently records migrations through `exgarasi_0050_revoke_legacy_seller_application_rpc` and `exgarasi_0049_seller_bulk_product_type_mapping`. The 0050 entry was applied before 0049; preserve the observed history and do not replay, reorder, rename, or edit historical migration records.

Migrations 0044–0050 have already been applied to the existing database and their targeted post-migration checks were recorded. Before any further DDL:
1. Inspect the exact source migration and its dependencies.
2. Compare the intended change with the live schema, function definitions, grants and RLS policies.
3. Verify a recoverable backup/PITR state and obtain a restore-test record.
4. Use a new forward-only migration; never rewrite or replay an applied migration.

The Supabase managed migration history and `public.schema_migrations` are not identical. The application ledger has 27 entries while the managed history has 50; the 16 historical managed entries without a corresponding application-ledger row must not be “fixed” by replaying DDL or blindly inserting ledger rows. Keep both histories immutable until a reviewed reconciliation manifest is approved.

Backup inventory, PITR retention and a restore drill have not been verified through the connected infrastructure tools. Database health is not evidence of recoverability. Do not perform risky Production DDL while recovery evidence is missing.

## Authentication and access

Better Auth uses the shared production host allowlist:
- `exgarasi.id`
- `www.exgarasi.id`
- `seller.exgarasi.id`
- `admin.exgarasi.id`

Production sessions are configured for secure parent-domain cookies at `.exgarasi.id`. Hostname routing is not authorization: every protected route and database operation must enforce role, ownership, store membership and RLS.

Seller onboarding remains invitation-only. Never add public Admin or Seller role registration. Provision the initial Super Admin through a controlled operator procedure, not a public endpoint.

## Portal routing and domain rollout

The application routing code implements:
- Customer storefront at `exgarasi.id`.
- `/seller/*` redirected to `seller.exgarasi.id`.
- `/admin/*` redirected to `admin.exgarasi.id`.
- Seller and Admin root paths rewritten to their dashboards.
- `www.exgarasi.id` redirected to the apex domain.

The Seller and Admin custom domains must be attached to the existing `exgarasi` Worker only after the routing/authentication code is deployed and verified. Confirm DNS, Cloudflare certificate status, sign-in, cross-subdomain session continuity, logout/session revocation, and role denial before enabling portal links.

## Commerce release gates

The existence of database tables or UI components is not proof of a complete transactional marketplace. Before enabling real transactions, verify end-to-end:
- Buyer cart, server-side price/stock validation and atomic multi-store checkout.
- Payment instruction, proof upload, Admin review and signed/idempotent provider webhook handling.
- Seller order processing, shipping provider booking and tracking events.
- Cancellation, refund, commission, seller payable, reconciliation and payout audit trail.
- Seller tenant isolation and Admin permission boundaries using separate test identities.
- Concurrent stock reservation/release/expiry/consumption and webhook replay protection.

Wallet and auction domain logic/tests are not a live wallet or auction service. Do not advertise wallet balances, top-ups, bidding, settlement or payouts until the transactional APIs, ledger, provider integration and reconciliation are implemented and tested.

## Media

Listing image object keys use the existing R2 bucket and `R2_PUBLIC_BASE_URL=https://media.exgarasi.id`. Confirm the custom media hostname, object access policy, upload authorization, file-type/size validation and image delivery before opening seller uploads broadly. Never expose R2 access credentials to browsers.

## Release checklist

- [ ] PR is reviewed, non-Draft, mergeable and all required CI checks pass.
- [ ] Production migration effects and ledger history are reviewed; no historical migration is replayed.
- [ ] Backup/PITR evidence and restore drill are verified before risky DDL.
- [ ] Payment and shipping providers are selected and their credentials/webhooks tested before live commerce.
- [ ] Buyer, Seller and Admin E2E journeys pass with separate identities.
- [ ] Seller/Admin hostnames are attached to the existing Worker and TLS is active.
- [ ] Cloudflare reports the expected deployed commit/version.
- [ ] Live smoke tests, monitoring and rollback procedure are recorded.
