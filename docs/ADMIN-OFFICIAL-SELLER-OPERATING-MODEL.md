# Admin Center and Official Exgarasi — Operating Model

**Status:** Proposed product and integration requirements, recorded 2026-12-06  
**Source direction:** The owner wants Admin staff accounts to operate the marketplace without selling, with Official Exgarasi selling through three public sub-seller storefronts: `@exgarasi.mini`, `@exgarasi.part`, and `@exgarasi.official`.  
**Code status:** This document records requirements; it does not claim that parent-organization/sub-store support is implemented.

## 1. Role separation

- Admin accounts are for marketplace operations. Admin staff do not own listings, inventory, carts, orders, or seller settlement as a consequence of their Admin role.
- Official Exgarasi is a separate seller business identity. Its sales are created and managed in Seller Center.
- Public handles are presentation identifiers. Stable seller/store IDs remain the authoritative owners of listings, stock, orders, commissions, and settlements.
- Hostname is never authorization. Server-side role, store membership, ownership, and database RLS remain authoritative.
- Admin access to a seller workflow must be an explicitly granted, narrowly scoped, auditable support action. Do not silently impersonate a seller or attribute staff actions to the seller.

## 2. Official Exgarasi store model

**Target concept:** one Official Exgarasi organization with three child storefronts:

| Public handle | Intended storefront scope | Store data boundary |
|---|---|---|
| `@exgarasi.mini` | Miniature and diecast products | Own catalog, inventory, orders, staff membership, and financial attribution |
| `@exgarasi.part` | Spare parts and automotive parts | Own catalog, inventory, orders, staff membership, and financial attribution |
| `@exgarasi.official` | Official brand storefront and other approved official products | Own catalog, inventory, orders, staff membership, and financial attribution |

The business owner must confirm the product scope of each store and whether the third storefront is a general Official catalog or only a verified brand shop.

Expected organization-level capabilities, subject to a backend contract:
- Organization owner can view all three stores and consolidated operational reports.
- A store manager or staff member can access only stores explicitly assigned to them.
- Catalog, inventory, fulfillment, and finance capabilities are independently assignable and least-privilege.
- Orders, stock movements, commission snapshots, settlement records, and audit events retain the exact child-store identity.
- Consolidated views are derived from authorized child-store data; they do not merge or rewrite historical records.

Until the schema/API owner verifies organization-to-store membership support, treat this hierarchy as a target model, not an existing capability. If the backend only supports independent stores today, retain separate stable store IDs and avoid fabricating parent membership in application code.

## 3. Admin and seller access matrix

| Capability | Platform Admin | Official organization owner | Child-store staff |
|---|---|---|---|
| Marketplace users, seller verification, moderation, categories, global settings | By explicit Admin permission | No, unless separately granted an Admin role | No |
| Create/edit Official listings and stock | No by default | Through Seller Center, for authorized stores | Through Seller Center, for assigned store and permission |
| View store orders and fulfillment | No seller ownership; Admin operations only through authorized Admin views | Authorized child stores | Assigned store only |
| Store-level financial reports | Admin finance permission and current data grant | Authorized child stores and permitted rollup | Assigned store only, with finance permission |
| Change roles or store membership | Admin role-management permission, with audit | Organization membership authority if supported | No |
| Change commission policy | Existing Admin permission and audited effective-date rules | No | No |

The application currently contains Finance and Moderator permission concepts, but database/RLS role alignment and safe role assignment are existing integration dependencies. This proposal does not authorize changing shared auth, role constraints, or grants.

## 4. Four-sector operating roadmap

Statuses below are planning checkpoints, not a claim that all workflows are complete. Confirm exact main/PR source before each implementation slice.

### 01 — Catalog and SKU

- Maintain automotive and non-automotive category taxonomy, optional subcategories, stable product/listing IDs, and SKU.
- Category changes must not delete products or rewrite SKU, listing IDs, or old order snapshots.
- Route each Official item to the intended child store; show the store identity to buyers.
- Keep Admin category maintenance separate from Seller product ownership.
- Acceptance: authorized staff can create/edit catalog data; invalid/disabled categories are blocked; existing products and historical orders remain intact; Buyer and Seller category choices agree.

### 02 — Inventory

- Show available stock, reserved stock, and stock movements per child store.
- Keep inventory adjustments attributable to a staff member, store, reason, and timestamp.
- Ensure concurrent order reservation and inventory edits cannot oversell or alter reserved stock.
- Acceptance: store isolation, reserved-stock protections, movement history, permission-denied cases, and concurrent reservation tests pass against an approved non-production fixture.

### 03 — Sales and invoices

- Monitor order and payment lifecycle, including provider status where the backend records it.
- Keep buyer receipt/order history and store fulfillment attributed to the correct child store.
- Define invoice numbering, issuer/legal identity, tax fields, currency, and cancellation/credit-note behavior with the business/accounting owner before generating official invoices.
- Acceptance: one order journey can be traced from cart through payment, child-store fulfillment, buyer history, and an auditable invoice/receipt without confusing operational gross totals with accounting revenue.

### 04 — Finance and reporting

- Show gross order value, platform commission, payment/provider fees, refunds, settlement, payout, expenses, and net results as distinct measures.
- Preserve commission precedence **seller → category → global**. Store-specific rates use the seller/store scope that the backend contract defines.
- Never set an implicit 5% default. Commission changes apply only to eligible future orders; order/commission snapshots remain immutable. Record actor, reason, before/after values, and effective time in audit history.
- Reconcile reports to payment, order, commission, refund, and settlement records. Label any incomplete operational snapshot clearly; do not call it a P&L or accounting report.
- Acceptance: totals reconcile by currency and child store, adjustments/refunds are represented once, role and store scopes are tested, and no rate change rewrites historical orders.

## 5. Cross-cutting security and audit requirements

- Deny by default and enforce permissions on every page, route handler, server action, and database operation.
- Verify direct-object references against the caller's Admin permission or store membership; a guessed store/order/product ID must not cross the boundary.
- Log sensitive actions with actor, action, target, timestamp, reason, and sanitized before/after values where safe.
- Keep audit records append-only for application flows; do not include credentials, payment secrets, or unnecessary personal data.
- Require explicit confirmation in the product for consequential seller/account/listing actions; preserve the reason and resulting state.
- Test Admin, Super Admin, Finance, Moderator, organization owner, store manager, catalog staff, fulfillment staff, and unauthenticated/unknown roles. Do not assign roles that the database does not accept.
- Test both UI visibility and server/API denial; hiding a button is not authorization.

## 6. Required decisions and integration requests

Before implementing parent/child Official stores, request backend/auth owner confirmation for:
1. Whether a store-organization relation already exists; if not, the owner-approved least-privilege schema/RPC/RLS design and its migration/recovery/test plan.
2. Store membership representation, permitted role set, organization owner transfer, staff invitation/removal, and account suspension behavior.
3. Unique public handle rules, rename/reservation policy, and the approved category/product scope for each Official handle.
4. Cross-store catalog, stock, order, commission, settlement, and reporting query contracts.
5. Whether child stores share a legal seller entity, tax identity, invoice numbering, settlement account, and commission override—or require separate identities.
6. Approved non-production database and role fixtures for E2E, isolation, concurrency, and audit tests.

Before implementing marketplace-wide Admin controls, suspend/restore, reports, invoice or accounting actions, request the responsible business/backend/payment owners' policy, API/RPC, audit, RLS, and rollback contracts. Keep existing Admin Phase 1 and separate Seller work intact while these requests are open.

## 7. Release and test gates

- Start from the exact current `main` head in an isolated worktree; preserve unrelated parallel work and keep the PR Draft.
- Run unit tests, lint, TypeScript, Next.js build, OpenNext/Cloudflare build, and `git diff --check` for the exact candidate head.
- Add role-matrix, IDOR, store-isolation, audit-redaction, commission-effective-date, category/SKU/history-preservation, and concurrency tests for the feature slice.
- Run authenticated browser E2E only against a target explicitly confirmed as non-production and disposable.
- Production remains read-only during QA. This document does not authorize schema changes, migrations, role grants, data writes, merge, or deployment.

## 8. Known baseline notes

- Admin category write behavior and Admin sales reporting already have separate ongoing implementation/release work; continue those branches/PRs and avoid duplicating their code.
- Existing Admin Phase 1 integration notes still defer seller suspension, reports, marketplace-wide operational settings, Finance/Moderator database alignment, DOKU, and approved non-production E2E.
- Seller settlement, payout, refunds, DOKU, invoice, and accounting/P&L must not be inferred from a dashboard aggregate.
