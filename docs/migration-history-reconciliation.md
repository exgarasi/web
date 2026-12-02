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
