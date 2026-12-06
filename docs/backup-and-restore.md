# EXGARASI backup and restore readiness

## Status

This document describes the approved backup design and the prerequisites for enabling it.
It does not perform a backup, upload objects, create credentials, or change production.

- Active database remains the existing Supabase PostgreSQL 17 project.
- Backup destination is the private Cloudflare R2 bucket `exgarasi-backups`.
- The existing `exgarasi-media` bucket remains the source of marketplace media.
- No scheduled job is enabled. The first run must be manual and reviewed.
- Restore testing must use an ephemeral PostgreSQL 17 service in GitHub Actions, never the production database.

## Required GitHub Actions secrets

Add these in GitHub repository Settings → Secrets and variables → Actions. Never paste values into issues, pull requests, source files, or chat.

| Secret | Purpose |
| --- | --- |
| `BACKUP_DATABASE_URL` | Read-only/direct PostgreSQL connection string for the active Supabase database. Use a dedicated backup login with only the catalog and table read privileges required by `pg_dump`; do not use the application runtime role or a Supabase service-role key. |
| `BACKUP_ENCRYPTION_KEY` | Random 32-byte key encoded as Base64. Store its recovery copy outside GitHub and outside R2. |
| `R2_ACCOUNT_ID` | Cloudflare account ID used to construct the S3-compatible endpoint. |
| `R2_ACCESS_KEY_ID` | S3-compatible R2 access key. |
| `R2_SECRET_ACCESS_KEY` | S3-compatible R2 secret. |
| `SUPABASE_URL` | Supabase project URL, used only for Storage inventory/download. |
| `SUPABASE_STORAGE_BACKUP_KEY` | Dedicated Storage API credential with the minimum required access to list and download the two private Storage buckets. Do not use a browser-exposed key. |

The R2 token must be deliberately scoped to read objects from `exgarasi-media` and write/list objects in `exgarasi-backups`. It must not have access to unrelated buckets or account administration. If the Cloudflare token interface cannot express these two bucket-specific permissions, stop and review the scope before creating it.

## Backup contents

A complete backup is a coordinated set, not only a PostgreSQL dump:

1. PostgreSQL custom-format dump, including application schemas, data, functions, triggers, policies, and database ACL metadata where applicable.
2. A reviewed allowlist of application roles and grants. Never export or restore all Supabase-managed global roles or password hashes. Provider-managed roles and provider-specific objects are excluded from role recreation.
3. R2 media object bytes plus a manifest preserving object key, size, content type, cache control, ETag/checksum where available, and custom metadata.
4. Supabase Storage object bytes plus a manifest preserving bucket, object name, size, content type, cache control, and user metadata where available.
5. A top-level manifest recording source project identity, PostgreSQL version, backup timestamp, dump format, object counts, excluded provider-specific components, and SHA-256 checksums.

The current read-only inventory found five JPEG objects in `exgarasi-media` (4,838,466 bytes total). The two Supabase Storage buckets `payment-proofs` and `seller-verification-documents` currently report zero objects. These are point-in-time inventory observations and must be refreshed during each backup.

## Encryption and integrity

- Encrypt every database dump, manifest, and object archive before upload using authenticated encryption (AES-256-GCM).
- Generate a unique nonce per encrypted artifact. Never reuse a nonce with the same key.
- Keep the encryption key separate from the backup bucket. A lost key makes the encrypted backups unrecoverable.
- Generate SHA-256 checksums for both plaintext inputs and encrypted outputs; verify the encrypted artifact after upload by downloading it and comparing the checksum.
- Validate archive integrity before encryption and again after decryption in the isolated restore job.
- Do not log connection strings, credentials, encryption keys, or decrypted data.

## Restore validation

The first restore drill must run against a disposable PostgreSQL 17 service container in GitHub Actions. It must not connect to the production database.

The drill is not considered passed until it verifies:
- encrypted artifacts decrypt successfully and match SHA-256;
- the PostgreSQL archive lists and restores successfully;
- expected schemas, tables, row counts, functions, triggers, RLS policies, and application grants are present;
- only reviewed application roles are recreated, without importing Supabase system roles or password hashes;
- R2 and Supabase Storage object counts and byte totals match their manifests;
- sampled objects can be read and their content metadata matches;
- database object references resolve to the corresponding restored files, where applicable.

Supabase-specific extensions and schemas (including `supabase_vault`) may not exist in vanilla PostgreSQL. The restore job must identify and document provider-managed dependencies rather than silently skipping errors. A successful vanilla PostgreSQL restore is not proof that every Supabase-managed service has been reproduced.

## Retention and scheduling

After a successful manual backup and restore drill, propose (but do not automatically enable) daily backups with 30-day retention and a monthly restore drill. Confirm current R2 usage and pricing before enabling recurring uploads. The backup bucket remains private; do not enable `r2.dev`, public domains, or application write access.

## Current blockers

- No database connection credential is available to the workflow.
- No R2 S3 credentials are configured for source-media read and backup-destination write.
- No Supabase Storage credential is configured for private-object inventory and download.
- No encryption key is configured in GitHub Secrets or independently escrowed.
- Therefore no dump, encryption, upload, checksum verification, or restore has been executed yet.

## Operational safety

- Trigger the initial workflow manually only.
- Never run migrations or write SQL against the production database as part of backup.
- Do not enable a schedule until the first full backup and isolated restore drill have both passed and been reviewed.
- Do not merge or deploy a backup workflow that lacks end-to-end object coverage and restore verification.
