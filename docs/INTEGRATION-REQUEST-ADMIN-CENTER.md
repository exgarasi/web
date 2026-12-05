# Integration Request — Admin Center

Base checked: `origin/main` at `4df23e1` (PR #48). The Admin Center work is isolated on `codex/admin-center`.

## Category management writes

- **Files affected by integration:** `database/**` policies/grants and a narrowly scoped admin category API/RPC; the local read-only view is `src/app/admin/categories/page.tsx`.
- **Current limitation:** `categories` only has a read policy in the available migrations. There is no role-authorized write RPC or matching audit contract.
- **Request:** approve a reviewed, forward-only RLS/grant/RPC design for create, edit, parent/child, sort order, and activation. The write must preserve old category references, product SKUs, and transaction snapshots and atomically append `audit_logs`.
- **Impact:** category changes are visible read-only until the database integration is approved and released.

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

## Worktree coexistence

- **Observed concurrent work:** `codex/seller-shipping-origin` had uncommitted seller shipping changes in its checkout. This branch uses an isolated worktree and does not include or modify those files.
