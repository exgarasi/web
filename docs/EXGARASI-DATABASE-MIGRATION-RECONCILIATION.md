# EXGARASI database migration reconciliation

**Status:** Audit completed; reconciliation not executed.  
**Target exposed by the connected Supabase account:** `EXGARASI-dev`.  
**Production routing:** Cloudflare Worker `exgarasi` serves `exgarasi.id` and `www.exgarasi.id`; its existing Hyperdrive binding points to the same `EXGARASI-dev` database.

## Verified facts

- Supabase managed migration history: **35** entries.
- Application ledger `public.schema_migrations`: **27** rows.
- The application ledger records files `0001`–`0015` and `0022`–`0033`; it does not record `0000`, `0016`–`0021`, or `0034`.
- Managed history includes `0000`, `0016`–`0021`, and `0034`. It also includes descriptive migration names for seller verification, seller documents, and the foreign-key index migration, while the application ledger/source uses numbered filenames for some corresponding work.
- The canonical PR branch has source files for `0001`–`0015` and `0022`–`0035`; it does not contain source files for `0000` or `0016`–`0021`.
- Live function `app_review_seller_verification` differs from checked-in migration `0015_secure_seller_verification_review.sql` (verified in the prior schema audit).
- Migration `0034_category_hierarchy.sql` exists in managed history and source, but is absent from the application ledger. Replaying it is unsafe because it includes upserts that reactivate categories.
- The custom migration runner has been changed to fail closed when managed history exists or the application ledger references source files missing from the checkout.

## Reconciliation matrix

| Area | Observed state | Required action |
|---|---|---|
| Database identity | Only `EXGARASI-dev` is exposed; Production Worker Hyperdrive targets it | Owner must confirm this is the intended live database. Do not create another project. |
| Managed history | 35 version/name records | Export the exact version/name list and retain it as the managed control-plane source. |
| Application ledger | 27 filename records | Do not insert/delete ledger rows until each managed version is mapped to the exact SQL and live effect. |
| Missing base source | `0000` absent from branch | Recover original source from trusted repository history/backup and compare with live roles/grants. |
| Missing intermediate source | `0016`–`0021` absent from branch | Recover exact source and compare with live functions, policies, grants, and constraints. |
| Descriptive migration names | Managed names differ from numbered application filenames for seller verification/documents/indexes | Record explicit version-to-filename mapping and checksums; do not infer equivalence from names alone. |
| Category hierarchy | Managed history contains `0034`; app ledger does not | Verify live category tree and migration effects. Never replay `0034` to repair the ledger. |
| Seller review function | Live definition differs from checked-in `0015` | Decide whether live definition is the intended hardened version; capture and review a forward-only corrective migration if required. |
| New fulfillment work | Source migration `0035` authored, not applied | Apply only after all above reconciliation and owner approval. |

## Safe reconciliation procedure

1. Confirm the intended database target by comparing the Cloudflare Worker’s existing Hyperdrive configuration with the Supabase project identity. No new infrastructure is required.
2. Take and verify a database backup/export before any write operation.
3. Export managed migration version/name records and the application ledger. Preserve immutable copies.
4. Recover missing SQL source files from trusted commits/backups; do not recreate them from migration names or guess their contents.
5. Compare each migration’s exact SQL/checksum against live schema objects: tables, columns, constraints, indexes, enum values, functions, triggers, RLS policies, grants, and data transformations.
6. Build a signed-off mapping table from managed version → original source file/checksum → observed live effect → application-ledger entry. Resolve every unmatched item before changing either ledger.
7. Use a forward-only corrective migration for actual schema/function drift. Ledger-only corrections must be separately reviewed and must not execute old DDL.
8. Validate the reconciliation using read-only catalog queries and repeatable tests. Only then review and apply migration `0035` through the approved Supabase migration workflow.
9. Re-run security/performance advisors and role-scoped integration tests after migration.

## Prohibited shortcuts

- Do not run `scripts/migrate.ts` against this database.
- Do not replay migrations `0000`–`0034`.
- Do not mark migrations as applied solely to make counts match.
- Do not edit or delete historical migration records without a reviewed mapping and backup.
- Do not apply migration `0035` while the target identity and migration history remain unresolved.
- No merge, deployment, live data changes, or paid infrastructure changes are authorized by this audit.
