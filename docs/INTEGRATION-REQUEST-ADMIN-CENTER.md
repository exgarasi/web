# Integration Request — Admin Center

Base checked: `main` at `4e4da251` (after PR #48 and four subsequent commits). The Admin Center work is isolated on `codex/admin-center`.

## Phase 1 scope agreement

The requester agreed to ship a narrowed Phase 1 and record the remaining capabilities as deferred. This is a scope reduction from the original Definition of Done; it does not claim that every Admin Center capability is complete.

### Included in Phase 1

- Marketplace dashboard using currently available seller, listing, order, customer, revenue, and commission records.
- Customer search, role/status visibility, and activate/suspend controls with audit history.
- Seller overview and the existing guarded seller-verification flow.
- Pending product approval/rejection through the existing moderation path.
- Global, category, and seller commission controls using the existing checkout priority (seller → category → global), explicit rates, audit history, and existing order snapshots.
- Read-only transaction/financial views for payment, payout, ledger, refund, and dispute records already present in the database. This does not claim a DOKU integration.
- Read-only audit history with sensitive metadata filtered from display.
- Official store support email and WhatsApp contact fields only.

### Phase 1 deferrals still outstanding

- Seller suspension/reactivation and suspension of active listings.
- Product/customer report queue and moderation-history backend for those actions.
- Marketplace-wide operational settings beyond the existing official-store contact fields.
- Finance and Moderator database role/RLS/grant alignment and safe role assignment.
- DOKU provider integration, webhook/signature handling, reconciliation, refunds, and sandbox validation.
- Live database/RLS integration testing and authenticated browser E2E until an approved disposable environment and role fixtures are provided.

The Phase 1 PR must remain Draft until the release QA gates in `docs/ADMIN-CENTER-QA.md` pass and the integration audit confirms that the deferred list is understood. The full original Definition of Done remains outstanding for Phase 2.

## Category management writes — Phase 2 implementation

- **Database contract verified read-only:** Supabase managed history contains `exgarasi_0045_category_admin_write_policy`; current `pg_policies` has Admin-guarded INSERT/UPDATE policies for `exgarasi_app`, and `information_schema.role_table_grants` confirms SELECT/INSERT/UPDATE without DELETE. `audit_logs` permits app INSERT under `app_is_admin()`. This project is used by the Production Worker, so no live data was changed during verification.
- **Implementation:** the Admin branch adds `GET/POST/PATCH /api/admin/categories` and a category/subcategory manager. Writes run through the authenticated request transaction and append `audit_logs` in that same transaction. The UI never exposes hard delete; legacy roots remain read-only; existing slugs cannot be edited.
- **Integrity:** category updates preserve category IDs and only update the `categories` row. They do not update or delete products, SKUs, listings, or order snapshots. Deactivation is non-destructive. The currently verified catalog roots are inactive; this code does not activate or otherwise modify existing category data automatically.
- **Validation:** unit, lint, typecheck, Next.js, and OpenNext checks are run on this branch. Authenticated database/browser E2E is still outstanding because the available EXGARASI-dev project is also the Production database and no local PostgreSQL fixture is available.
- **Release status:** category-management code was deployed directly to Cloudflare Worker `exgarasi` on 2026-12-06 (version `cc38ff05-7010-49cd-8660-418f27e9597a`) under the requester's explicit Production deployment authorization. PR #62 remains Draft and unmerged pending integration audit. Post-deploy unauthenticated smoke checks returned health 200, category API 403, and Admin page redirect 307. No migration or live category data change was made.

## Seller suspension, active listing suspension, and reports

- **Files/services affected:** new reviewed admin database functions and grants for `stores.status`, `listings.status` / product moderation, and a report queue API if report records are introduced.
- **Current limitation:** migration 0015 revokes direct seller-status updates and exposes only the pending verification decision function. The existing listing moderation function handles pending approval/rejection only. No product-report table/API is present in the checked repository.
- **Request:** provide narrow Admin/Super Admin functions for seller suspension/reactivation, active listing suspension with a reason and moderation history, and define the source/retention policy for customer reports. Each function must atomically write a minimal audit event.
- **Impact:** seller verification and pending product approval/rejection continue to use their existing guarded paths. Suspension and report triage remain unavailable until coordinated.

## Global marketplace settings

- **Files/services affected:** shared database/API configuration and Cloudflare environment, outside this Admin Center branch's ownership.
- **Current limitation:** no marketplace settings store or supported read/write API exists for operational flags or marketplace-wide configuration.
- **Request:** coordinator to assign a shared-backend owner and define the allowed settings, storage, authorization, audit, and rollout path. The Admin Center currently edits only the official store's existing `support_phone` / `support_email` fields.

## Finance-role access and DOKU

- **Files/services affected:** database role constraints, RLS/grants, payment provider backend and provider credentials/webhooks.
- **Current limitation:** application RBAC names a Finance role, but current schema/RLS authorizes platform-wide reads and audit writes through `app_is_admin()` (Admin/Super Admin). DOKU is not a provider integration in the available payment code; the finance view shows provider IDs/statuses already stored in `payments` only.
- **Request:** coordinator to confirm Finance-role database permissions and DOKU integration owner/contract before enabling those surfaces. Do not infer DOKU status or present missing transactions as complete.

## Finance and Moderator roles

- **Files affected:** database `user_roles` role constraint, authorization functions/policies, matching grant configuration, and the Admin role assignment workflow.
- **Current limitation:** the application permission map knows Finance and Moderator, but the schema `user_roles.role` constraint currently only accepts `buyer`, `seller`, `admin`, `super_admin`, and `support`.
- **Request:** review and coordinate role constraint/RLS/grants before assigning those roles in any environment. No shared auth or schema changes are included in this branch.

## Non-production QA environment

- **Current limitation:** the connected Supabase project returned no development branches, and this checkout contains only environment examples, not a configured local/preview `AUTH_SECRET`, trusted host, database binding, or role fixtures.
- **Request:** provision/identify a disposable non-production Supabase branch and preview configuration with Admin, Super Admin, Finance, Moderator, and buyer test accounts. Confirm explicitly that the target is not used by Production before any test writes.
- **Impact:** browser E2E and database/RLS integration tests remain pending. No live database writes were performed.

## Worktree coexistence

- **Observed concurrent work:** `codex/seller-shipping-origin` had uncommitted seller shipping changes in its checkout. This branch uses an isolated worktree and does not include or modify those files.
