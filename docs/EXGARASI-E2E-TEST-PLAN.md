# EXGARASI Buyer / Seller / Admin end-to-end test plan

**Status:** Test matrix prepared. No live transactional E2E tests executed.  
**Target:** Existing Production infrastructure only. No separate Preview/Dev project is to be created.

## Safety prerequisites

1. Confirm the database behind the Production Worker and reconcile managed Supabase migration history with `public.schema_migrations`.
2. Confirm the latest release candidate has passed CI and is deployed only after explicit release approval.
3. Owner designates dedicated Buyer, invite-only Seller, and Admin test accounts. Do not use real customer accounts.
4. Owner approves a disposable test listing/order and cleanup plan. Do not create orders, alter stock, approve payments, upload payment proofs, or send email during testing without that approval.
5. Use manual-payment test orders only. Never initiate a real bank transfer or QRIS payment as part of QA.
6. Record request IDs, timestamps, actor role, expected result, actual result, and cleanup confirmation. Redact tokens, secrets, addresses, and payment details.

## Buyer scenarios

| ID | Scenario | Expected result |
|---|---|---|
| B-01 | Sign in and access buyer account | Active buyer reaches own account only |
| B-02 | Manage profile and address book | Buyer manages own records; cannot access another buyer's records |
| B-03 | Browse catalog and add available item to cart | Only active, approved listings can be purchased |
| B-04 | Checkout with manual bank transfer or QRIS | One order per idempotency key; inventory is reserved once |
| B-05 | Upload valid payment proof | Private object and proof record are created; duplicate pending proof is rejected |
| B-06 | View order status | Buyer sees only their order and current payment status |
| B-07 | View shipment and tracking | Buyer sees sub-order status, courier, tracking number, and tracking events |
| B-08 | Request another buyer's order ID | API returns privacy-preserving not-found/forbidden without disclosing details |

## Seller scenarios

| ID | Scenario | Expected result |
|---|---|---|
| S-01 | Invite-only seller signs in after admin approval | Seller Center is available only to approved seller |
| S-02 | Seller views own listings and stock | Only stores seller owns or is authorized to manage are visible |
| S-03 | Increase physical stock with a reason | Physical and available stock increase; stock movement is audited |
| S-04 | Decrease physical stock below reserved quantity | Request rejected; no stock changes |
| S-05 | Invalid stock delta, missing note, or foreign listing ID | Validation or authorization rejects request |
| S-06 | Process paid order | Transitions only awaiting_fulfillment → processing → ready_to_ship → shipped |
| S-07 | Attempt to fulfill unpaid order or skip a state | Database function rejects the transition |
| S-08 | Enter courier and tracking number | Shipment and first tracking event are recorded atomically |
| S-09 | Seller from another store attempts update | Request forbidden; no shipment/order data changes |

## Admin scenarios

| ID | Scenario | Expected result |
|---|---|---|
| A-01 | Admin signs in | Admin routes require active admin permission |
| A-02 | Review seller verification | Only authorized admin role can approve/reject; audit history recorded |
| A-03 | Review payment proof | Payment/order status updates atomically; duplicate review rejected |
| A-04 | Moderate catalog listing | Only catalog-authorized admin roles can moderate |
| A-05 | Finance, moderator, and support role boundaries | Each role accesses only explicitly granted permissions |
| A-06 | View audit history | Actor, action, resource, timestamp, and safe metadata are available |

## Cross-role and resilience checks

- Unauthenticated requests return 401.
- Cross-buyer and cross-store access returns 403 or privacy-preserving 404.
- Seller cannot change payment state, price, commission, or buyer details.
- Seller cannot fulfill an order before payment is verified as paid.
- Concurrent inventory adjustments and fulfillment updates do not oversell or create duplicate shipments.
- Repeated requests do not duplicate stock movements, payment proofs, shipments, or order transitions.
- Invalid JSON, oversized request bodies, malformed UUIDs, invalid courier/tracking data, and unsupported states are rejected.
- Buyer tracking page refreshes without stale cached data.
- Email verification, password reset, and provider failover use dedicated test inboxes and owner-approved send limits only.

## Production runtime certification

Read-only checks to record:

1. `https://exgarasi.id/api/health/db` returns HTTP 200 and `status=ok`.
2. Health response reports the least-privilege runtime role, not a privileged migration/service role.
3. Cloudflare Worker `exgarasi` serves the intended deployed version on both `exgarasi.id` and `www.exgarasi.id`.
4. Hyperdrive resolves to the owner-confirmed database target.
5. R2 public media domain and private payment-proof storage behave as intended.
6. Authentication, email provider, and payment-proof configuration are verified without exposing secrets.
7. Review production error logs for uncaught exceptions, database connection failures, and unexpected 5xx responses during the test window.

## Evidence and sign-off

The test run is complete only when every applicable scenario has an evidence record and pass/fail result, temporary test data is reconciled, and the owner approves the release. A successful TypeScript/unit/build CI run alone is not Buyer/Seller/Admin E2E certification.
