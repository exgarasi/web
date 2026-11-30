# Production certification follow-up — 2026-11-30

## Verified from the production browser

The owner opened `https://exgarasi.id/api/health/db` directly in Chrome. The returned JSON was:

```json
{
  "status": "ok",
  "database": "connected",
  "provider": "postgresql",
  "security": "least_privilege_role_active"
}
```

This confirms the HTTP endpoint returned a healthy response at the time of the owner's browser test, the Worker could reach PostgreSQL, and the endpoint reported the least-privilege runtime role as active. This is not a substitute for Buyer/Seller/Admin end-to-end tests.

## Migration reconciliation — read-only findings

- Supabase managed history contains 35 entries.
- `public.schema_migrations` contains 27 filename entries.
- The application ledger contains `0001`–`0015` and `0022`–`0033`; it does not contain `0000`, `0016`–`0021`, or `0034`.
- Historical SQL snapshots for `0016`–`0021` are archived under `database/archive/managed-history/`; they must never be executed from that archive.
- Archived `0016` and `0017` have the same Git blob SHA and identical SQL. Do not treat them as separate executable source until the original mapping is proven.
- `0000_exgarasi_database_roles` source remains unrecovered. Do not reconstruct or fabricate it from current state.
- `0034_category_hierarchy` exists in managed history and source but is absent from the application ledger. It contains category upserts/reactivation behavior; do not replay it merely to align ledger counts.
- The live seller-review function has stronger checks than checked-in migration `0015`; preserve and compare the live definition before proposing a forward-only correction.

## Legacy seller RPC exposure

Read-only inspection confirmed that the live database contains:
- `public.app_submit_seller_application(text,text,text,text)`
- `public.seller_bulk_upsert_listing(uuid,uuid,jsonb,text[])`

Both were observed with EXECUTE available to `exgarasi_app`. The first conflicts with the agreed invite-only Partner Seller model. The second is a legacy bulk-write implementation and must not be used as the current CSV import path.

The canonical release source has reviewed API routes for seller listing creation, CSV preview/export, fulfillment, and tracking. The current source-only migration `0036_revoke_legacy_seller_write_rpcs.sql` proposes revoking the legacy function grants. Do not apply it until all production call sites have been confirmed absent and a verified database backup is available.

## Release candidate status

- PR #27 CI passed on commit `7b674cd7bce2553bc1e25231caf2f4eaed2ca239` for lint, typecheck, 23 unit tests, Next.js build, and Cloudflare OpenNext build.
- CI success is code/build validation only; it does not certify live marketplace flows.
- Migrations `0035`, `0036`, and `0037` are source-only and unapplied.
- Buyer, Seller, and Admin end-to-end checks remain outstanding, including payment-proof access, seller inventory, fulfillment, shipment/tracking, and admin moderation.
- No database migration, production data write, merge, or deployment was performed during this certification follow-up.

## Required next actions

1. Recover the original `0000` SQL from a trusted backup/operator archive and compare it with live roles and grants.
2. Resolve the 0016/0017 duplicate source mapping and verify the live effects of 0018–0021 and 0034.
3. Obtain and verify a database backup before any production DDL.
4. Confirm there are no deployed call sites for the two legacy seller RPCs; then review migration 0036 as a forward-only security correction.
5. Review migration 0035 and 0037 against live catalog state and verify their execute grants, policies, and constraints.
6. Complete safe Buyer/Seller/Admin end-to-end tests using designated test accounts and non-settling payment test data.
7. Re-run CI on the final PR head and request release-owner approval before merge/deploy.

## Safety rule

Never replay historical migrations to repair ledger counts. Never edit migration ledgers to make the counts match without an exact version-to-source-to-live-effect mapping. Do not apply schema changes without a verified backup and explicit release approval.
