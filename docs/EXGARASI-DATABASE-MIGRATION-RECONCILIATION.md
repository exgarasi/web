# EXGARASI database migration reconciliation

**Status:** Audit completed; reconciliation not executed.  
**Target exposed by the connected Supabase account:** `EXGARASI-dev`.  
**Production routing:** Cloudflare Worker `exgarasi` serves `exgarasi.id` and `www.exgarasi.id`; its existing Hyperdrive binding points to the same `EXGARASI-dev` database.

## Verified facts

- Supabase managed migration history: **35** entries.
- Application ledger `public.schema_migrations`: **27** rows.
- The application ledger records files `0001`–`0015` and `0022`–`0033`; it does not record `0000`, `0016`–`0021`, or `0034`.
- Managed history includes `0000`, `0016`–`0021`, and `0034`. It also includes descriptive migration names for seller verification, seller documents, and the foreign-key index migration, while the application ledger/source uses numbered filenames for some corresponding work.
- The canonical PR branch has active migration files for `0001`–`0015` and `0022`–`0035`. Historical source snapshots for `0016`–`0021` have now been recovered from `integration/preview-marketplace` into `database/archive/managed-history/` (archive only; not executable). The `0000_exgarasi_database_roles` source was not found on any checked Git branch.
- Live function `app_review_seller_verification` differs from checked-in migration `0015_secure_seller_verification_review.sql`: the live definition also requires a document object key before approval and a minimum rejection note.
- Live functions `app_submit_seller_application` and `seller_bulk_upsert_listing` exist and have `EXECUTE` granted to `exgarasi_app`. The former implements buyer-initiated seller application, which conflicts with the invite-only Partner Seller policy; no caller route exists in the canonical release branch. The latter hardcodes `product_type='diecast'` and directly updates physical stock; it must not be exposed by the unsafe CSV route.
- Recovered 0016 and 0017 archive files have the same Git blob SHA and identical SQL content; the 0017 file header still labels itself migration 0016. This needs an explicit mapping, not a guess.
- Migration `0034_category_hierarchy.sql` exists in managed history and source, but is absent from the application ledger. Replaying it is unsafe because it includes upserts that reactivate categories.
- The custom migration runner has been changed to fail closed when managed history exists or the application ledger references source files missing from the checkout.
- The orphan Supabase CLI migration `supabase/migrations/0007_fix_order_rls_recursion.sql` had no matching version in managed migration history, while its function and policy effects were already present in the database. It has been moved to `database/archive/managed-history/` so it is not picked up as a new migration by a future Supabase CLI push.

## Managed migration version mapping

| Managed version | Managed name | Source file / note |
|---|---|---|
| 20261118121053 | 0000_exgarasi_database_roles | Original source still missing |
| 20261126180913 | seller_verification_workflow | `database/0014_seller_verification_workflow.sql` |
| 20261126180917 | secure_seller_verification_review | `database/0015_secure_seller_verification_review.sql`; live function has stronger checks |
| 20261128131713 | 0016_secure_seller_bulk_listing_write | Archived historical source |
| 20261128131851 | 0017_fix_seller_bulk_image_key_validation | Archived source is identical to 0016 (same Git blob SHA) |
| 20261128145751 | 0018_seller_self_service_application | Archived; conflicts with invite-only policy |
| 20261128150344 | 0019_fix_seller_application_phone_validation | Archived historical source |
| 20261128150407 | 0020_fix_seller_application_phone_regex | Archived historical source |
| 20261128150558 | 0021_fix_seller_bulk_image_key_regex | Archived historical source |
| 20261128200434 | seller_document_security | `database/0026_seller_document_security.sql` |
| 20261128200506 | seller_document_owner_upload | `database/0027_seller_document_owner_upload.sql` |
| 20261129130629 | index_uncovered_foreign_keys | `database/0029_index_uncovered_foreign_keys.sql` |
| 20261129185900 | 0034_category_hierarchy | Source exists; absent from application ledger |

The remaining managed records map to same-numbered active migration files. This mapping is for audit only; it does not establish that every historical SQL file matches the live effect.

## Stage 2 — Read-only schema and security audit (2026-11-30)

- All **38 public tables** inspected have RLS enabled. None currently has `FORCE ROW LEVEL SECURITY`; the runtime role is not the table owner, while the audited `SECURITY DEFINER` functions run as the database owner and therefore require explicit authorization checks.
- For the sensitive tables inspected, direct table grants were not found for `anon` or `authenticated`. The application uses the server-side `exgarasi_app` role and transaction-local `app.user_id` context set after Better Auth session validation.
- Buyer policies scope orders, payments, payment proofs, carts, and tracking reads to the authenticated buyer. Store-member policies scope seller order, shipment, inventory, and listing reads to the relevant store. Admin-only write policies use `app_is_admin()`, which checks `admin` and `super_admin` roles.
- Inventory constraints enforce non-negative physical/reserved stock and `reserved_stock <= physical_stock`. The adjustment RPC also rejects a decrement that would put physical stock below reserved stock. Current read-only counts found no invalid inventory rows, active reservations, shipment rows, or tracking rows.
- The live `shipments` and `tracking_events` tables and columns required by migration `0035` exist. `exgarasi_app` has INSERT/SELECT grants on these tables but no direct UPDATE grant; the planned write path is the restricted `SECURITY DEFINER` function, not direct client table writes.
- Migration `0035` was audited against live enums, columns, constraints, RLS policies, grants, and triggers. The source was hardened to reject orders outside `paid` / `processing` / `partially_shipped` and to reject a repeated `shipped -> shipped` transition that could otherwise rewrite tracking details and append duplicate events. Its execute grant remains limited to `exgarasi_app`; PUBLIC, anon, and authenticated are revoked.
- Migration `0035` remains **source-only and unapplied**. No SQL migration, RLS change, grant change, or production data write was executed.
- Supabase Security Advisor returned no security lints at audit time. Performance Advisor still reports multiple permissive policies and index/workload notices; these require separate policy consolidation/query-plan review, not blind index deletion.

## Reconciliation matrix

| Area | Observed state | Required action |
|---|---|---|
| Database identity | Only `EXGARASI-dev` is exposed; Production Worker Hyperdrive targets it | Owner must confirm this is the intended live database. Do not create another project. |
| Managed history | 35 version/name records | Export the exact version/name list and retain it as the managed control-plane source. |
| Application ledger | 27 filename records | Do not insert/delete ledger rows until each managed version is mapped to the exact SQL and live effect. |
| Missing base source | `0000_exgarasi_database_roles` is absent from all checked Git branches | Recover original source from a trusted backup/export or prior operator archive and compare with live roles/grants. Do not fabricate an original migration. |
| Intermediate source | `0016`–`0021` recovered from a legacy branch and stored under `database/archive/managed-history/` | Compare exact SQL/checksums with managed version records and live functions. Keep archive-only; do not replay. Resolve the identical 0016/0017 content and the 0018 invite-only conflict. |
| Descriptive migration names | Managed names differ from numbered application filenames for seller verification/documents/indexes | Record explicit version-to-filename mapping and checksums; do not infer equivalence from names alone. |
| Category hierarchy | Managed history contains `0034`; app ledger does not | Verify live category tree and migration effects. Never replay `0034` to repair the ledger. |
| Seller review function | Live definition differs from checked-in `0015`; it has stronger document/rejection-note checks | Preserve the live definition as evidence, decide whether it is the intended hardened version, and capture a forward-only corrective migration only if required. |
| New fulfillment work | Source migration `0035` authored and hardened, not applied | Apply only after all above reconciliation, backup verification, target confirmation, and owner approval. |

## Safe reconciliation procedure

1. Confirm the intended database target by comparing the Cloudflare Worker’s existing Hyperdrive configuration with the Supabase project identity. No new infrastructure is required.
2. Take and verify a database backup/export before any write operation.
3. Export managed migration version/name records and the application ledger. Preserve immutable copies.
4. Recover missing SQL source files from trusted commits/backups; do not recreate them from migration names or guess their contents.
5. Compare each migration’s exact SQL/checksum against live schema objects: tables, columns, constraints, indexes, enum values, functions, triggers, RLS policies, grants, and data transformations. Include the live `app_submit_seller_application` and `seller_bulk_upsert_listing` functions and their grants in the access review.
6. Build a signed-off mapping table from managed version → original source file/checksum → observed live effect → application-ledger entry. Resolve every unmatched item before changing either ledger.
7. Use forward-only corrective migrations for actual schema/function drift. Migration `0036` proposes revoking `exgarasi_app` execution on the legacy public seller-application and bulk-listing RPCs; review this against the current deployed application before applying. Ledger-only corrections must be separately reviewed and must not execute old DDL.
8. Validate the reconciliation using read-only catalog queries and repeatable tests. Only then review and apply migration `0035` through the approved Supabase migration workflow.
9. Re-run security/performance advisors and role-scoped integration tests after migration.

## Prohibited shortcuts

- Do not run `scripts/migrate.ts` against this database.
- Do not replay migrations `0000`–`0034`.
- Do not mark migrations as applied solely to make counts match.
- Do not edit or delete historical migration records without a reviewed mapping and backup.
- Do not apply migration `0035` while the target identity and migration history remain unresolved.
- No merge, deployment, live data changes, or paid infrastructure changes are authorized by this audit.
