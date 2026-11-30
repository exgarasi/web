# EXGARASI Production runtime audit

**Audit date:** 2026-11-30  
**Scope:** Read-only Cloudflare configuration and Supabase catalog inspection. No deployment, migration, data write, secret read, or infrastructure change was performed.

## Cloudflare Worker

- Worker script: `exgarasi`.
- Production Worker Domain: `exgarasi.id`, enabled.
- `www.exgarasi.id` has a proxied Cloudflare DNS record associated with the Worker origin.
- Latest observed production deployment: `2026-11-29T19:10:55Z`.
- Latest observed active version: **168**, version ID `8d6faa91-4743-4021-9817-acfa96937055`.
- Observed latest deployment ID: `3dd9090d-fbfb-4ea2-95e6-844752091e03`.
- Worker observability and persisted invocation logs are enabled with a 100% head sampling rate.
- Cloudflare Observability showed **0 active issues** for Worker `exgarasi` at audit time. Usage over the last 7 days showed 15,800 events for `exgarasi`; 20 historical events were attributed to service label `exgarasi-preview` on 2026-11-28. The current Worker script inventory contained only `exgarasi` (no active script named `exgarasi-preview`). This is historical telemetry, not proof of a currently running Preview environment; no logs or cache were deleted.
- Existing bindings include R2 bucket `exgarasi-media`, public media base `https://media.exgarasi.id`, Hyperdrive `HYPERDRIVE`, email provider secrets (Resend and Brevo), Google OAuth secrets, Auth secret, and a Supabase service-role secret. Secret values were not read.
- `SUPABASE_SERVICE_ROLE_KEY` is not referenced by the checked-in application source from the prior audit; do not remove it without a separate dependency review.

## Hyperdrive and database target

- Hyperdrive config: `exgarasi-db`, ID `2dd24d3626a04be0a66a138b4e8bfdb3`.
- Origin host: `db.yttwrhnbbbcnbvvkukdz.supabase.co`.
- Database: `postgres`; runtime database role: `exgarasi_app`.
- Origin connection limit: 20; Hyperdrive caching disabled.
- Connected Supabase project ID: `yttwrhnbbbcnbvvkukdz`, project label **EXGARASI-dev**.
- The production Worker therefore currently uses this project as its database target. The label is inconsistent with the user's production-only requirement, but this audit does not assume the project is a separate environment; owner confirmation is required.

## Application health check

- Source route `/api/health/db` exists and returns HTTP 200 only when the database connection succeeds and `current_user = exgarasi_app`.
- The live HTTP response was not obtained during this audit. Source inspection and Cloudflare binding inspection do not prove that the live route currently returns 200.
- No production authenticated Buyer/Seller/Admin transactions were executed.

## Release alignment

- The active Worker version above predates the current PR #27 source commits made on 2026-11-30.
- PR #27 has not been merged or deployed. Its seller fulfillment, inventory tests, and buyer tracking changes are not active in Production.
- No Preview/Dev project, Supabase project, Worker, R2 bucket, paid service, or other resource was created.

## Certification result

**NOT CERTIFIED.** Production runtime certification requires all of the following:

1. Owner confirms that Supabase project `EXGARASI-dev` is intentionally the existing database used by the Production Worker.
2. Database migration histories and live schema/function drift are reconciled safely.
3. Latest PR #27 candidate passes all CI checks and receives explicit merge/deployment approval.
4. After approved deployment, the live `/api/health/db` endpoint is verified to return HTTP 200 and `least_privilege_role_active`.
5. Approved role-specific end-to-end tests are completed with dedicated non-customer accounts and disposable test records.
6. Worker error logs and database connection behavior are reviewed during the test window.

Do not deploy or alter the existing Worker/Hyperdrive configuration as part of this audit.
