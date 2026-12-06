# Admin Center QA Plan

## Agreed Phase 1 release boundary

The requester approved a narrowed Phase 1 scope. The shipped phase covers existing-data dashboard, customer status management, seller overview and existing verification, pending listing moderation, commission configuration, read-only financial monitoring, redacted audit history, and official-store contact fields. The deferred feature list is maintained in `docs/INTEGRATION-REQUEST-ADMIN-CENTER.md`; Phase 1 must not be described as completion of the original full Admin Center Definition of Done.

Before merge, require: repository CI green; full unit suite green or a documented, owner-approved exception; authenticated browser acceptance on a non-production preview; and an integration audit that accepts the Phase 1 boundary and deferred work. A successful compile or GitHub mergeability status alone is not release approval.

## Test approach

Use three layers: automated unit/route-policy tests on every change; isolated integration tests against a disposable Supabase development branch; and browser acceptance checks on an authenticated, non-production preview. Do not use production identities, orders, payments, or PII as test fixtures.

## Automated coverage in this branch

- Role and route-policy matrix for Admin, Super Admin, Finance, Moderator, buyer, and unauthenticated requests.
- Commission resolution priority, no-rule behavior, and explicit rate bounds.
- Category slug normalization, namespace and parent validation, bounded request body parsing, Admin-only write guard, audit transaction path, and hard-delete rejection.
- Recursive audit metadata redaction, including arrays, nested objects, sensitive key variants, and output size/depth bounds.
- Repository-wide lint, TypeScript, Next.js build, and Cloudflare OpenNext build.

## Functional acceptance matrix

| Area | Positive cases | Negative / integrity cases |
| --- | --- | --- |
| Dashboard | Counts and financial totals match the database query window and currency | Non-platform roles do not receive platform-wide totals; empty datasets render cleanly |
| Customer management | Search, role visibility, suspend, reactivate, status history | Invalid ID/status, self-suspension, unauthorized role, privileged-account update, and repeat no-op |
| Seller management | Seller profile and latest verification state are visible | Direct status mutation remains unavailable without the approved database function |
| Verification and moderation | Approve/reject pending seller or listing through the existing guarded path | Wrong role, unknown ID, already-decided item, invalid decision, and concurrent decision |
| Categories | Admin/Super Admin can add catalog roots/subcategories, rename, reparent children, reorder, and activate/deactivate; each mutation is audited | Finance/Moderator cannot write; legacy categories and existing slugs are read-only; no hard delete; invalid hierarchy or inactive parents are rejected; product IDs, SKUs, listings, and order snapshots stay unchanged |
| Commission | Seller override, category rule, and global rule; zero and 100% are explicit valid rates | Missing rate has no default; invalid range/precision/scope/target is rejected; unrelated rule stays active; historical order snapshot is unchanged |
| Finance | Existing orders, payment provider status, payout, ledger, refund, and dispute data are read-only | Finance role is denied platform-wide DB data until RLS/grants permit it; unknown provider is never labeled DOKU |
| Audit | Sensitive actions produce actor, action, resource, timestamp, and minimal before/after metadata | Sensitive metadata is redacted; audit write failure rolls back the sensitive mutation; unauthorized audit read is denied |
| Settings | Official contact updates validate and persist through the existing store record | Invalid E.164/email, empty/no-op request, missing official store, and non-admin mutation are rejected or safely reported |

## Security and data-integrity checks

1. For each Admin endpoint, verify the role guard executes before any database read/write. Test both route access and component visibility; hidden controls are not authorization.
2. Exercise object-level authorization using IDs for another customer, seller, category, listing, order, and official store. Verify only explicitly authorized Admin/Super Admin functions can mutate them.
3. Verify malformed JSON, primitive JSON, wrong field types, oversized search input, invalid UUIDs, and unsupported enum values fail closed with stable 4xx responses and no database effects.
4. Verify sensitive updates and their audit record are in one transaction. Force the audit insert to fail in an isolated test database and confirm the business update rolls back.
5. Run two simultaneous commission updates for the same scope. Confirm serialization, one active rule per scope, complete before/after history, and no effect on pre-existing order/sub-order snapshots.
6. Test stale sessions, revoked/inactive accounts, role changes, CSRF/origin behavior, and rate limits against a non-production preview using the shared auth owner’s approved test identities.
7. Review logs and responses for PII, payment credentials, provider secrets, document URLs, SQL text, and internal exception details.

## Browser acceptance

Run on desktop and mobile widths with Admin, Super Admin, Finance, Moderator, and buyer test identities. Check navigation visibility, direct URL access, keyboard and screen-reader labels, loading/empty/error states, form validation, duplicate submit prevention, and successful reload after mutation. Use a disposable fixture set; capture no real customer data in screenshots or test artifacts.

## External prerequisites / not verified here

- An approved disposable PostgreSQL/Supabase fixture with test identities and explicit confirmation that it is not Production. The connected EXGARASI-dev project is used by the Production Worker and must not be used for write E2E.
- Admin identities for each role and confirmed RLS/grants. Current `user_roles` schema does not allow Finance or Moderator even though app permission maps define them.
- Admin APIs for seller suspension, active-listing suspension, and customer-report triage.
- Agreed marketplace settings store/API and DOKU sandbox, webhook/signature, idempotency, refund, and reconciliation contract.
- Local/preview runtime secrets and trusted host configuration to perform browser E2E. The local smoke test currently fails before render because `AUTH_SECRET` is absent.

## Resolved suite issue

The streaming-limit test in `tests/request-form-data.test.ts` now uses a deterministic byte stream for the over-limit case. A real Node/undici `FormData` encoder emitted an asynchronous stream error when cancelled mid-upload, after the test assertion had passed. This test-only fixture change keeps the byte-limit behavior under test and does not modify the shared request parser or payment/seller APIs.

## Phase 1 release status

- Admin-specific tests, lint, TypeScript, Next.js build, and Cloudflare OpenNext build passed in the latest local run.
- The full unit suite is green (85/85 passed) after isolating the Node/undici cancellation behavior in the test fixture.
- Browser E2E and database/RLS integration tests are not run because a disposable test project, `AUTH_SECRET`, trusted preview host, and role-specific test identities are not yet available.
- Keep the pull request Draft until these gates pass or the integration auditor records an explicit exception and accepts the deferred scope.

## Phase 2 category branch status

- Category write policies/grants were verified read-only on the connected database: `exgarasi_app` has category SELECT/INSERT/UPDATE, Admin-checked insert/update policies exist, and app-level DELETE is absent. `audit_logs` supports Admin-checked INSERT.
- The Admin category route/UI uses the existing policy and writes audit events in the same authenticated database transaction. No migration or category/product data mutation is included.
- Category changes pass local unit tests, lint, TypeScript, Next.js build, and OpenNext build. Authenticated role/RLS and browser E2E still require an isolated local/non-production database fixture.

## Production read-only smoke test

Checked on 2026-12-05 using unauthenticated GET requests only; no customer data was printed and no write/mutation request was sent.

- `GET https://admin.exgarasi.id/`: HTTP 200.
- `GET https://admin.exgarasi.id/api/health/db`: HTTP 200; database connected and least-privilege runtime role active.
- `GET https://admin.exgarasi.id/admin/dashboard`: HTTP 307 to sign-in without a session.
- Anonymous GET to existing seller-verification and payment admin APIs: HTTP 403 Forbidden.
- Anonymous GET to the Phase 1 customer, commission, and seller APIs: HTTP 404, confirming those branch routes are not deployed to Production.

This confirms the current Production Worker and database are serving requests. It is a smoke/security check of the currently deployed version, not an E2E test of the Draft PR. Do not create test data or exercise mutating Admin controls against Production as part of this check.

## Category management Production deployment

Deployed on 2026-12-06 to Cloudflare Worker `exgarasi`, version `cc38ff05-7010-49cd-8660-418f27e9597a`, from the Admin Phase 2 branch after local tests, CI, Next.js/OpenNext builds, and Wrangler dry-run passed. No migration or category data changes were performed.

Unauthenticated Production GET smoke checks after deployment:

- `GET /api/health/db`: HTTP 200.
- `GET /api/admin/categories`: HTTP 403, as expected without an Admin session.
- `GET /admin/categories`: HTTP 307 to `/`, as expected without a session.

Authenticated category CRUD, audit rollback, and RLS behavior remain unverified in Production; use an isolated non-production fixture for those cases. The catalog roots remain inactive until an Admin explicitly changes them.
