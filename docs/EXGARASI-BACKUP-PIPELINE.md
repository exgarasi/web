# EXGARASI encrypted backup pipeline

## Scope and safety

This is a manually triggered, encrypted PostgreSQL logical backup pipeline. It is deliberately not connected to deployment, migrations, DNS, or application release workflows.

It currently dumps only the application schemas `public` and `better_auth` from the explicitly supplied PostgreSQL connection. It does **not** yet archive Supabase-managed Auth internals, Storage object bytes, R2 media objects, role passwords, or a complete managed-role/grant reconstruction. Therefore this is a database-snapshot component, not yet the complete disaster-recovery backup requested for EXGARASI.

The job is manual-only and requires the exact confirmation text `BACKUP-EXGARASI`. It writes encrypted archives only to the existing R2 bucket `exgarasi-backups`. It does not restore anything and must not be treated as proof of recoverability until a separate restore test succeeds.

## GitHub Actions configuration

Configure these repository Actions secrets (never commit or paste their values into chat):

- `EXGARASI_DATABASE_URL`: direct PostgreSQL connection string for the verified source project. Prefer a dedicated read-only backup role with SELECT on the required schemas and a TLS connection. Do not use a service-role/API key.
- `EXGARASI_R2_ACCOUNT_ID`: Cloudflare account ID.
- `EXGARASI_R2_ACCESS_KEY_ID`: scoped R2 access key ID.
- `EXGARASI_R2_SECRET_ACCESS_KEY`: scoped R2 secret access key.

Configure these Actions variables:

- `EXGARASI_R2_BUCKET`: exactly `exgarasi-backups`.
- `EXGARASI_AGE_RECIPIENT`: age public recipient generated offline. Keep the matching age identity/private key offline or in a separate protected restore environment; never add it to this backup job.

R2 credentials should be scoped to this bucket only, with object read/write/list permissions required for backup verification. Do not grant account-wide admin permissions.

## Manual execution

1. Confirm the connection string points to the known source database `EXGARASI-dev` (project ref `yttwrhnbbbcnbvvkukdz`) and not the empty restore-test project.
2. Add the GitHub secrets and variables above.
3. Open GitHub Actions → **EXGARASI encrypted database backup** → Run workflow.
4. Enter `BACKUP-EXGARASI`.
5. Confirm the run completed and the object exists in R2. The workflow checks upload presence with `HeadObject`; separately verify SHA-256 after downloading the encrypted object.
6. Do not delete the unencrypted dump from a secure local environment unless its checksum and encrypted copy have been verified. The workflow removes its temporary plaintext dump after encryption.

## Restore gate

A separate controlled restore procedure must download the encrypted archive, verify `encrypted.sha256`, decrypt using the offline age identity, verify `database.sha256`, inspect the archive with PostgreSQL 17 `pg_restore --list`, then restore into the isolated Supabase project `exgarasi-backups`. Never point restore commands at the source database.

## Remaining backup scope before declaring DR-ready

- Reconcile managed migration history (35 records) with the application ledger (27 rows); do not replay or fabricate historical migrations.
- Export a reviewed, selective role/grant manifest without password hashes or secrets.
- Inventory and archive actual bytes from Supabase Storage buckets `payment-proofs` and `seller-verification-documents`, plus the relevant R2 media bucket `exgarasi-media`.
- Verify all object counts, sizes, SHA-256 checksums, and restore behavior.
- Document retention, rotation, restore ownership, and periodic restore-test cadence.

No migration, source database write, production deploy, DNS change, or secret update is performed by this workflow.
