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

## Current release candidate recheck

- PR #27 remains Open and unmerged. Its head is `4c713543845ad868ea30b35eba3dc9de44164b74`.
- GitHub Actions run `46422870485` completed successfully for that commit. The `validate` job passed.
- PR #27 is mergeable according to GitHub metadata, but mergeability is not release approval.
- No PR review threads were present at the time of recheck.
- The active Cloudflare Worker deployment remains version `8d6faa91-4743-4021-9817-acfa96937055`, created 2026-11-29 19:10:55 UTC. The PR head is not deployed.
- No merge, deployment, production DDL, or production data write was performed.

## Migration reconciliation — read-only findings

- Supabase managed history contains 35 entries.
- `public.schema_migrations` contains 27 filename entries.
- The application ledger contains `0001`–`0015` and `0022`–`0033`; it does not contain `0000`, `0016`–`0021`, or `0034`.
- Historical SQL snapshots for `0016`–`0021` are archived under `database/archive/managed-history/`; they must never be executed from that archive.
- Archived `0016` and `0017` have the same Git blob SHA and identical SQL. Do not treat them as separate executable source until the original mapping is proven.
- `0000_exgarasi_database_roles` source remains unrecovered. Do not reconstruct or fabricate it from current state.
- `0034_category_hierarchy` exists in managed history and source but is absent from the application ledger. It contains category upserts/reactivation behavior; do not replay it merely to align ledger counts.
- Live catalog inspection found 42 categories, all 42 active at the time of the query. This is a snapshot, not proof that migration 0034 is safe to replay.
- Live enum inspection confirmed the listing/order/sub-order status values referenced by the current candidate migrations exist.
- Live schema inspection confirmed the shipment and tracking columns referenced by migration 0035 exist.
- The live seller-review function has stronger checks than checked-in migration `0015`; preserve and compare the live definition before proposing a forward-only correction.

## Legacy seller RPC exposure

Read-only inspection confirmed that the live database contains:
- `public.app_submit_seller_application(text,text,text,text)`
- `public.seller_bulk_upsert_listing(uuid,uuid,jsonb,text[])`

Both are SECURITY DEFINER functions and both still have EXECUTE available to `exgarasi_app`. EXECUTE is not granted to `anon` or `authenticated`. The first conflicts with the agreed invite-only Partner Seller model. The second is a legacy bulk-write implementation and must not be used as the current CSV import path.

The current source-only migration `0036_revoke_legacy_seller_write_rpcs.sql` proposes revoking the legacy function grants. It must not be applied until all production call sites are conclusively checked and a verified backup/restore point is confirmed.

## New migration functions — live status

Read-only inspection found no live functions with these new names:
- `app_seller_update_fulfillment`
- `app_seller_add_tracking_event`
- `app_admin_review_listing`

Their source migrations `0035` and `0037` remain unapplied. The live tables and enum values they reference exist, but that alone does not certify the function logic, grants, concurrency behavior, or API integration.

## Backup and operational constraint

The connected Supabase project `EXGARASI-dev` is Active/Healthy and is the database targeted by the production Worker's Hyperdrive configuration, as confirmed by the owner. The available connected Supabase actions did not expose a verified backup inventory/export or restore test. Therefore, backup existence and recoverability are **not certified by this audit**. Do not infer a verified backup merely from a plan tier or an assumed daily schedule.

## Release gates still open

1. Recover the original `0000` SQL from a trusted backup/operator archive and compare it with live roles and grants.
2. Resolve the 0016/0017 duplicate source mapping and verify the live effects of 0018–0021 and 0034.
3. Verify an actual recoverable database backup/restore point before any production DDL.
4. Confirm no deployed application call sites depend on the two legacy seller RPCs; then review migration 0036 as a forward-only security correction.
5. Review migration 0035 and 0037 against live catalog state, policies, constraints, role grants, and API routes.
6. Complete safe Buyer/Seller/Admin end-to-end tests using designated test accounts and non-settling payment test data. This requires approved test identities and disposable records; none were created in this audit.
7. Re-run CI on the final PR head and obtain release-owner approval before merge/deploy.

## Safety rule

Never replay historical migrations to repair ledger counts. Never edit migration ledgers to make the counts match without an exact version-to-source-to-live-effect mapping. Do not apply schema changes, create test transactions, merge, or deploy without verified recovery capability and explicit release authorization.
