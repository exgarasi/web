# EXGARASI.ID — Security Audit

**Date:** 2026-11-30  
**Scope:** application source, connected Supabase schema/catalog metadata, RLS policies, grants, and selected upload/fulfillment paths. This is not a penetration test or full Production runtime certification.

## Findings

| Severity | Finding | Evidence | Action/status |
|---|---|---|---|
| Critical | Live auction has no app/API bidding enforcement | No auction route, UI, or safe server-side bid write path was found in the source reviewed. | Keep bidding unavailable until atomic validation, role enforcement, and race tests exist. |
| High | Database migration history is not reconciled | Supabase managed history has 35 entries; application ledger has 27. Migration 0034 is managed-applied but absent from the app ledger; original 0000 source remains missing. | Fail closed; no replay or ledger edits. Reconcile exact version/source/effect mapping first. |
| High | Legacy seller RPCs remain executable by the runtime DB role | `app_submit_seller_application` and `seller_bulk_upsert_listing` are still granted to `exgarasi_app`; they conflict with invite-only Seller policy and bulk listing has hardcoded diecast/stock writes. | Migration 0036 is source-only and must be reviewed before any execution. No caller route was found in the canonical release branch. |
| High | Listing image upload parses multipart data before enforcing actual streamed body size | Route checks Content-Length, then calls `request.formData()`; per-file and aggregate checks happen after parsing. Missing/incorrect Content-Length can bypass the early request cap. | Payment-proof route now uses bounded streaming parser. Listing-image route still needs the same bounded parser before Production release. |
| Medium | Image validation checks signatures, not full decoding or dimensions | JPG/PNG/WebP signatures are checked; no full decoder validation or pixel-dimension limit was found. | Add safe decode/dimension limits before public media release. |
| High | API/role authorization coverage is incomplete | Existing tests cover selected admin and seller paths, not the complete unauthenticated/buyer/seller/store-member/admin/super-admin ownership matrix. | Add role/IDOR integration tests before live certification. |
| Medium | Selected API errors could disclose internal details | Reviewed routes previously returned raw error messages for unexpected failures. | Map known application errors and use generic public messages otherwise. |
| Medium | External provider configuration is outside this code review | Local tests do not exercise runtime providers or real email delivery. | Verify through the approved release process. |
| Medium | Data access policy and workload review remains necessary | Supabase Security Advisor returned no security lints; Performance Advisor reports multiple permissive-policy and index/workload notices. | Consolidate redundant policies only after reviewing behavior; do not drop indexes blindly. |

## Controls observed

- All 38 inspected public tables have RLS enabled.
- Sensitive tables inspected had no direct table grants to `anon` or `authenticated`; application access is mediated by the server-side `exgarasi_app` role.
- `withAuthenticatedDb` validates a Better Auth session, resolves the application user ID, and sets `app.user_id` transaction-locally before database queries.
- Buyer order/payment reads are scoped to the buyer; Seller reads are scoped to store membership; Admin checks use `app_is_admin()` and the `admin` / `super_admin` roles.
- Direct write policies for shipment/tracking are admin-only. The planned Seller write path is a restricted function with explicit identity, store-role, payment, and state-transition checks.
- Inventory has database checks for non-negative physical/reserved stock and reserved stock not exceeding physical stock. The stock-adjustment function prevents decrementing below reserved stock.
- Listing image uploads authorize listing/store ownership before R2 writes, validate JPG/PNG/WebP signatures, cap each image at 8 MB and aggregate images at 20 MB, and clean up uploaded objects when the DB insert fails. The request-body streaming cap still needs to be moved ahead of multipart parsing.
- Payment-proof uploads use private object storage, verify buyer/order/payment/shipping state under row locks, clean up an uploaded object if the database write fails, and now apply a streaming request-body cap before multipart parsing.
- Seller CSV export is read-only, scoped to owned/member stores, uses private no-store responses, and neutralizes spreadsheet formula cells.
- Checkout delegates order creation to a database transaction function; payment review locks relevant rows and writes audit events.
- Migration runner refuses to run when managed Supabase migration history exists; archived migrations are outside its top-level active-file scan.
- Secret values were not read, changed, or copied.

## Migration 0035 review

- Live schema contains the required `sub_orders`, `orders`, `payments`, `shipments`, `tracking_events`, and `audit_logs` tables/columns and required status enums.
- `exgarasi_app` has INSERT/SELECT grants on shipment/tracking tables but no direct UPDATE grant. Migration 0035 restricts function EXECUTE to `exgarasi_app` and revokes PUBLIC, anon, and authenticated.
- The source was hardened to reject orders outside `paid`, `processing`, and `partially_shipped`, and to reject repeated `shipped -> shipped` calls that could rewrite shipment details and append duplicate events.
- The function remains `SECURITY DEFINER`; its explicit identity, admin/store-member, payment, and transition checks are mandatory because it executes with owner privileges.
- Migration 0035 is not applied. No schema, policy, grant, or customer data was changed during this audit.

## Security validation still required

- Complete role and ownership matrix for unauthenticated, buyer, seller, store member, admin, and super-admin paths.
- Safe bounded parsing and full image decode/dimension validation for listing uploads.
- Revoke unused legacy Seller RPC grants through a reviewed forward-only migration.
- Concurrency/idempotency checks for checkout, stock, payment review, and fulfillment.
- Complete database migration reconciliation, including missing original migration 0000 and the 0034 ledger mismatch.
- Restore and runtime-configuration verification through approved internal controls.
- Review logs for personal data and verify private media delivery/signature expiry.

No database policy was disabled, no secret was modified, no migration was executed, and no customer data was changed.
