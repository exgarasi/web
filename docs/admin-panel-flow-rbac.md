# Admin Center roles and operating model

## Goal

Keep one Admin Center with role-based access to marketplace operations. Super Admin has every permission declared by the Admin application, including permissions added later. Other roles stay limited to the work they need.

Application permissions are not a substitute for database authorization. A role may only be assigned or used for writes after its database role constraint, authenticated database context, RLS policies and audit behavior are confirmed by the database owner.

## Current roles

| Role | Responsibility | Current Admin Center access | Limits |
|---|---|---|---|
| **Super Admin** | Platform ownership, emergency access, access governance and all marketplace operations | Every `AdminPermission`; customer, seller, catalog, order, payment, finance, commission, audit and settings areas | Role assignment must be audited; no self-escalation |
| **Admin** | Day-to-day marketplace operations | Dashboard, customers, catalog and moderation, sellers, orders, payment verification, commission, audit and settings | Cannot manage roles or finance operations |
| **Finance** | Financial reconciliation and reporting | Dashboard, order read, finance read/manage | No customer, seller, catalog, payment verification or settings access |
| **Moderator** | Listing quality and marketplace content review | Dashboard, catalog read/moderate, seller read | No account status, seller verification, orders or financial access |

Permission keys are defined in `src/lib/admin-role-permissions.ts`; navigation visibility is derived from those same permissions. Unknown role names fail closed. Multiple roles can contribute permissions to navigation and route access.

## Work routing

1. **Customer support:** inspect customer/order context and escalate account actions. Current `users.manage` combines directory access and status changes, so a support-only read role is not yet safe. Split it into `users.read` and `users.status.manage` before granting customer-support access.
2. **Seller operations:** review seller profiles and process invitations or verification. Keep verification decisions restricted to roles with an approved authenticated database/RLS contract.
3. **Catalog operations:** moderators triage and decide pending listing reviews. Catalog edits and product creation remain Admin/Super Admin operations. Suspending approved listings and report lifecycle need a dedicated audited backend contract.
4. **Order operations:** Admin can manage operational order flows; Finance has read access for reconciliation. Refunds, disputes and settlement decisions require explicit financial contracts and audit events.
5. **Finance:** reconcile orders, payments, settlements and commission records. Separate reporting from money movement; any future payout/refund permission should be independently gated and audited.
6. **Platform settings:** reserve marketplace-wide settings, permission management and critical changes for Super Admin unless a narrower permission is explicitly approved.

## Roles to add after backend approval

These are proposed job roles, not currently assignable Admin roles:

- **Customer Support:** read customer context and orders; no suspension or role changes by default.
- **Seller Operations:** read seller accounts and handle an approved subset of onboarding actions.
- **Catalog Moderator:** read and moderate catalog queue; no product creation or category configuration.
- **Finance Analyst:** read financial reports and reconciliation; no payment verification, refunds or settlement writes.
- **Finance Operator:** explicit, audited permission for approved payment/settlement actions.

Before adding any role, split broad permissions where needed, confirm the database accepts the role, align RLS with the application policy, and add authenticated role-fixture tests. Do not add roles only to the TypeScript union and assume they can be safely granted.

## Super Admin guarantee

`roleHasPermission("super_admin", permission)` grants every `AdminPermission` at the application layer, rather than relying only on a manually maintained list. Server routes still authenticate the user and query the database in the caller's authenticated context. The automatic grant does not bypass RLS or expand database grants.

## Current integration limits

- The role map is application code; role assignment UX/API and audit-backed role changes are not implemented by this document.
- Finance and Moderator database role support and RLS need database-owner confirmation before broad activation.
- Admin account status, seller moderation, financial mutations and sensitive settings must continue to produce audit history.
- Production and EXGARASI-dev data must not be used for role-write tests; use an approved isolated fixture environment.

