# Archived migration source snapshots

These SQL files were recovered from the legacy `integration/preview-marketplace` Git branch because Supabase managed migration history records versions 0016–0021 while the canonical release branch did not contain those files.

**Archive only — never execute these files from this directory.** They are retained to compare historical SQL with the live schema and function definitions during migration reconciliation. They are not active migrations and must not be moved into the active `database/` migration directory without a separate review.

Important findings:
- The recovered 0016 and 0017 files have the same Git blob SHA and identical SQL content; the 0017 file header still labels itself migration 0016.
- Migration 0018 creates `app_submit_seller_application`, a buyer-initiated public seller application function. This conflicts with the currently agreed invite-only Partner Seller model. The function exists in the connected database and has EXECUTE granted to `exgarasi_app`; the canonical release branch has no route calling it. Review its reachability and prepare a forward-only privilege correction if required.
- Migration 0016/0017/0021 define `seller_bulk_upsert_listing`. The live function exists and is executable by `exgarasi_app`. It hardcodes `product_type='diecast'` and directly updates physical stock; do not expose this function through a CSV route without a separately reviewed rewrite.
- The 0019/0020 seller application migrations revise phone regex handling. Keep all original snapshots immutable for audit.

The original `0000_exgarasi_database_roles` source was not found on any checked Git branch and remains an unresolved reconciliation item.
