# EXGARASI migration history reconciliation — read-only audit

Snapshot: 2026-12-01
Project: `yttwrhnbbbcnbvvkukdz` (`EXGARASI-dev`, used by the deployed Production application)

## Production branch and release boundary

Cloudflare Workers Builds was inspected read-only: the live Worker `exgarasi` tracks `main`, auto-build is enabled, Previews are disabled, and the latest successful Production build used commit `b37dd554`. A merge to `main` is therefore a Production deployment action and requires explicit approval.

The previous PR #38 branch was 115 commits ahead and 2 behind `main`. PR #9 was based on closed, unmerged PR #8, whose base was 293 commits ahead and 15 behind `main`. This branch is newly based on the current Production `main` commit so it avoids inheriting those unrelated histories.

## Dependency baseline

The integration branch pins `@opennextjs/cloudflare` at `1.20.19`; its committed npm lockfile resolves `glob` 14.0.7 and the dependency graph resolves `glob` 14.0.7; see lockfile for all transitive versions. The combined-branch CI `npm audit --audit-level=moderate` gate passed on the committed lockfile in runs #1350 and #1351.

## Observed state

- Supabase managed migration history contains **43 entries**.
- `public.schema_migrations` contains **27 rows** (`filename`, `applied_at`).
- The two ledgers are not equivalent. Some migrations have different managed names (for example, `seller_verification_workflow` versus `0014_seller_verification_workflow.sql`), so compare normalized migration identity, not raw display names.
- Managed migrations not represented by a corresponding row in `public.schema_migrations` include:
  - `0000_exgarasi_database_roles`
  - `0016_secure_seller_bulk_listing_write`
  - `0017_fix_seller_bulk_image_key_validation`
  - `0018_seller_self_service_application`
  - `0019_fix_seller_application_phone_validation`
  - `0020_fix_seller_application_phone_regex`
  - `0021_fix_seller_bulk_image_key_regex`
  - `0034_category_hierarchy`
  - `0035_seller_fulfillment_tracking`
  - `0037_admin_listing_moderation`
  - `0038_seller_invitation_update_privilege`
  - `0039_auth_identity_sync_hardening`
  - `0040_admin_catalog_queue`
  - `0041_official_store_and_admin_listing`
  - `0042_official_listing_inventory_trigger_fix`
  - `0043_official_listing_inventory_conflict_target`
- Source migration `0036_revoke_legacy_seller_write_rpcs.sql` exists in the repository but has no matching entry in the observed managed history. Treat it as unverified/unapplied until its effects are compared with live function ACLs and later migrations.
- Migrations `0016`, `0017`, and `0021` are represented in the managed ledger and source tree. The `0017_fix_seller_bulk_image_key_validation.sql` file is not a distinct fix: its content is byte-for-byte identical to migration `0016` (same blob SHA), and its header still says `0016`. The commit adding `0017` was titled “fix(db): correct seller bulk image key validation” but the committed SQL repeats `0016`. Migration `0021` is the first source file in this chain that changes the regex to `[.]`. Treat `0017` as an applied-history/source discrepancy, do not edit or replay it, and verify the live function definition against the exact managed migration record before any reconciliation. The files remain absent from current `main` until an approved merge.
- Proposed migrations `0044`–`0049` are source-only and are not present in the managed ledger snapshot.

## Safe reconciliation sequence

1. Freeze all migration execution and all manual writes to either ledger.
2. Export/read-only snapshot the managed migration history, application ledger, live schema objects, function definitions/owners/ACLs, constraints, triggers, and relevant RLS policies.
3. Normalize migration names to canonical source filenames, preserving original managed timestamps and original application-ledger timestamps.
4. For every managed migration, identify the exact immutable source file and verify its checksum against the repository/history. Do not infer that similarly named files are equivalent.
5. Reconstruct missing source files only from exact applied SQL where available, clearly marking reconstructed provenance. Do not rewrite historical migration contents. Explicitly resolve the `0017` duplicate-source discrepancy before declaring source checksums matched.
6. Investigate `0036` separately: compare its intended revocations with current ACLs and later migration effects; do not replay it.
7. Produce a reviewed reconciliation manifest listing each migration as applied+matched, applied+source-missing, source-only/unapplied, or ambiguous.
8. Only after owner approval, choose a single canonical ledger strategy and apply a separately reviewed, auditable reconciliation operation. Never blindly insert rows or replay historical DDL.
9. Keep `0044`–`0049` blocked until the manifest is signed off and the release sequence is tested against a schema-equivalent environment approved by the owner.

## Safety status

This audit is read-only. No SQL writes, migration execution, ledger edits, data changes, merges, or deployments were performed. The custom migration runner's guard against running when managed history already exists must remain in place.


## Recheck — 2026-12-02 (read-only)

The current database was re-queried after the earlier certification note. The managed history still has 43 entries and the application ledger has 27 rows. The 27 application-ledger rows map to managed entries after normalizing five historical display-name aliases:

| Application ledger filename | Supabase managed migration name |
|---|---|
| `0014_seller_verification_workflow.sql` | `seller_verification_workflow` |
| `0015_secure_seller_verification_review.sql` | `secure_seller_verification_review` |
| `0026_seller_document_security.sql` | `seller_document_security` |
| `0027_seller_document_owner_upload.sql` | `seller_document_owner_upload` |
| `0029_index_uncovered_foreign_keys.sql` | `index_uncovered_foreign_keys` |

The remaining 16 managed entries without a corresponding application-ledger row are the exact list above. No application-ledger-only rows were observed. This is a name/identity reconciliation only; it does not prove exact SQL checksums or justify writing either ledger.

### Live function verification

Read-only `pg_get_functiondef` and ACL inspection now confirms:

- `app_seller_update_fulfillment` exists and its live body matches the source definition in `0035_seller_fulfillment_tracking.sql`.
- `app_seller_add_tracking_event` exists and its live body matches the source definition in `0035_seller_fulfillment_tracking.sql`.
- `app_admin_review_listing` exists and its live body matches `0037_admin_listing_moderation.sql`.
- All three functions are SECURITY DEFINER and have EXECUTE granted to `exgarasi_app`; their presence corrects the older 2026-11-30 certification note that said these functions were absent. The 0035 and 0037 managed migration entries are present.
- The live `seller_bulk_upsert_listing` still hardcodes `product_type='diecast'` and lacks catalog-root mapping. The live image-key regex uses the corrected `[.]` form found in 0021.
- `app_submit_seller_application` still exists as SECURITY DEFINER and has EXECUTE granted to `exgarasi_app` (and `service_role`). No application route calling this legacy RPC was found in the current source search; this conflicts with the invite-only Partner Seller model.

### Forward-only security correction

This integration branch adds source-only migration `0050_revoke_legacy_seller_application_rpc.sql`, which revokes EXECUTE on the unused legacy seller-application RPC from runtime/public API roles. It does not revoke `seller_bulk_upsert_listing`, because the proposed Seller CSV flow uses that RPC and migration 0049 explicitly redefines its validation and grants. Migration 0036 remains immutable/unapplied and must not be applied out of sequence: it revokes both functions, so if it is ever included in an approved sequence, migration 0049 must follow it to restore only the intended CSV RPC grant.

### Current schema readiness

- The live category table still contains the legacy category tree; the six new `catalog-*` roots and `category_legacy_mappings` are not present. Migration 0044 is therefore a real schema prerequisite for the new category UI and CSV product-type mapping.
- Migrations 0044–0049 and 0050 are source-only; none is present in the 43-entry managed history.
- Migration 0017 remains an unresolved source-provenance discrepancy even though the live image-key regex is corrected. Do not rewrite or replay 0016/0017/0021.
- No verified backup inventory or restore test is available from the connected tools. This blocks any Production DDL until the owner verifies recoverability.

No SQL writes, DDL, migration execution, ledger edits, test records, or customer-data changes were performed during this recheck.

## Checksum and recoverability recheck — 2026-12-02

### Ledger identity result

The live read-only recheck confirms:
- Managed ledger: 43 rows.
- Application ledger: 27 rows.
- All 27 application rows map to managed rows after the five aliases listed above.
- Exactly 16 managed rows have no application-ledger counterpart: `0000`, `0016`–`0021`, `0034`, `0035`, and `0037`–`0043`.
- There are no application-ledger-only rows.

The application ledger is an incomplete secondary index of managed migration history, not a complete representation of applied migrations. The 16 gaps must not be fixed by replaying DDL.

### Managed SQL fingerprint inventory

An MD5 fingerprint was computed read-only from each managed migration's stored statement array using `md5(array_to_string(statements, E'\\n-- statement boundary --\\n'))`. This fingerprint inventory is from the live managed statement records; source-to-managed checksum comparison for every one of the 43 entries remains outstanding.

Critical confirmed anomaly:
- Managed `0016_secure_seller_bulk_listing_write`: MD5 `a9f461f44a28771ffe50a8f8191bcf14`, SQL length 6,210.
- Managed `0017_fix_seller_bulk_image_key_validation`: MD5 `a9f461f44a28771ffe50a8f8191bcf14`, SQL length 6,210.
- Their stored SQL bodies are identical; the archived repository files for 0016 and 0017 are also byte-for-byte identical and retain the 0016 header. The managed 0017 entry did not apply a distinct correction.
- Managed `0021_fix_seller_bulk_image_key_regex`: MD5 `3b3db98b528b9e1408b3b6d8469086cf`, SQL length 6,214; its stored body uses the corrected `[.]` regex.

This is a confirmed historical source discrepancy. Do not edit, delete, re-label, or replay the managed 0017 row or its DDL. Keep the historical record immutable.

### Missing historical source / unapplied source

- Managed `0000_exgarasi_database_roles` has no corresponding `database/0000_...sql` file in the current repository tree. Its exact stored SQL is retained in the managed statement record and may be recovered into a clearly marked archive only after provenance review.
- Managed `0016`–`0021` source files are retained under `database/archive/managed-history/`, not the active migration directory.
- Active source file `database/0036_revoke_legacy_seller_write_rpcs.sql` exists but has no managed-history row. It is not proof of an applied migration and must not be executed merely to align numbering.
- Managed 0034, 0035, and 0037–0043 have no application-ledger rows but their source files exist in the active `database/` directory.

### Backup / restore evidence

The connected project metadata reports `EXGARASI-dev`, region `ap-southeast-1`, Postgres 17.12, status `ACTIVE_HEALTHY`. The available connected Supabase tools do not expose backup inventory, backup timestamp, PITR retention, a downloadable backup artifact, or restore-test results. Backup existence and restoreability are **not verified**. Project health is not backup evidence.

### Decision

No ledger repair is justified yet. Preserve both ledgers unchanged. Before any Production DDL:
1. Export and checksum all 43 managed SQL statement bodies and all 27 application-ledger filenames.
2. Compare every managed SQL body to the exact repository source or recovered immutable archive; record exact-match, normalized-match, mismatch, or source-missing.
3. Recover the exact 0000 source from the managed statement record into an archive only after review.
4. Keep the 0017 duplicate anomaly documented; never rewrite applied history.
5. Obtain backup/PITR evidence from Supabase dashboard/provider and perform a documented restore drill to an owner-approved isolated target. Do not create a paid branch/project without explicit cost approval.
6. Produce an owner-reviewed reconciliation manifest. Any later ledger-only metadata change must be a separately approved, reversible, audited operation; no migration DDL should be replayed.