# Customer Portal — Integration Requests

Branch: `codex/customer-checkout-payment-audit`

Base: `main` at `d3a0b2302ebaee8e4c4a5b63c848ef0dfabf4c00`

## Implemented within Customer Portal ownership

- Catalog filters for product type, condition, stock availability, and price order use the existing catalog database query.
- Product detail uses the existing `stores.support_phone` as the partner seller WhatsApp contact. Official listings read `EXGARASI_OFFICIAL_WHATSAPP` from runtime configuration; no official number is present in the checked-in configuration.
- Vehicle details use a direct-contact presentation and do not render an add-to-cart action.
- Order history shows payment state alongside order and per-store fulfillment state. Existing order detail continues to show tracking number and tracking events.
- Homepage latest and Official sections read active, approved listings from the existing database; the mobile navigation exposes marketplace and account routes.
- Public store pages now support the seeded EXGARASI Official store and use its dedicated `EXGARASI_OFFICIAL_WHATSAPP` binding; Official product pages link to that store page.
- Customer checkout hides QRIS for USD orders. This is a presentation guard only; the trusted backend must enforce the final payment-method × currency matrix.
- Checkout delegates order creation to `create_order_from_cart`; the coordinator read-only verified the active EXGARASI-dev function rejects vehicle orders with `VEHICLE_NOT_PURCHASABLE`. Customer API now maps that response to HTTP 409 and shows a localized recovery message. No duplicate backend or cart guard was added.

## Verified existing backend behavior

The active EXGARASI-dev `create_order_from_cart` function checks the authenticated buyer's active cart before creating a new order and raises `VEHICLE_NOT_PURCHASABLE` for cars, motorcycles, bicycles, and scooters. The Customer Portal checkout calls this function as the authoritative order boundary. Existing retries of previously created idempotent orders are preserved by the function.

The cart API may still contain a vehicle row from a stale or direct request, but that row cannot be converted into a new order. Vehicle detail offers direct seller contact only.

## Requests requiring coordinator/backend integration

### 1. Payment-method × currency policy

The portal now offers manual QRIS only for IDR and keeps bank transfer available for IDR/USD. The shared checkout function and payment-instruction API still do not enforce currency-specific capabilities, and bank-transfer instructions do not declare their settlement currency.

Please confirm whether bank transfer supports USD and expose the approved method/currency capabilities through the trusted backend. Reject unsupported pairs before order/payment creation. DOKU remains a separate deferred integration below.

#### Acceptance matrix — current manual flow

| Method × cart currency | Current Customer UI | Current trusted path | Acceptance / readiness |
|---|---|---|---|
| Manual bank transfer × IDR | Offered | `/api/checkout` accepts `manual_bank_transfer`; `create_order_from_cart` accepts the method and homogeneous currency. Instructions require `PAYMENT_BANK_NAME`, `PAYMENT_BANK_ACCOUNT_NAME`, and `PAYMENT_BANK_ACCOUNT_NUMBER`. | Conditional. Owner must confirm the account settles IDR and the official instructions are configured. Buyer pays only after shipping/final total is confirmed, uploads proof, and Admin verifies it. |
| Manual bank transfer × USD | Offered | Same method is accepted; neither checkout RPC nor instruction payload binds bank instructions to a currency. | Blocked pending owner confirmation of USD settlement and a trusted backend capability check. Do not claim this route is payable based on UI visibility alone. |
| Manual QRIS × IDR | Offered | `/api/checkout` and the RPC accept `manual_qris`; instructions depend on `PAYMENT_QRIS_IMAGE_URL`; proof is reviewed manually by Admin. | Conditional. Owner must verify the image is the official merchant QR and confirm whether it is static/dynamic and how exact amount/expiry is handled. Pay only the confirmed final IDR total. |
| Manual QRIS × USD | Disabled in Customer UI | The shared RPC checks that the method name is allowed and the cart has one currency, but has no method × currency rule; a direct authenticated API request can bypass the UI guard. The instruction endpoint also has no order/currency argument. | Not accepted. Backend owner must reject this pair before creating an order/payment and ensure instructions cannot imply it is supported. |
| DOKU Checkout × IDR | Not offered | No DOKU adapter or checkout option; API and RPC accept only manual method strings. | Not implemented. Requires approved DOKU product/channel contract, sandbox credentials, backend transaction boundary, callback/webhook integration and tests. |
| DOKU Checkout × USD | Not offered | No DOKU adapter or currency/capability contract. | Not implemented. DOKU and finance owners must confirm merchant account, channel and settlement support for USD; do not infer from the fact that listings can be priced in USD. |

#### Manual-flow acceptance checks

1. Each method is visible only when its server-approved method × currency pair is configured. A forged unsupported pair is rejected before order/payment creation.
2. Missing or incomplete bank/QR instructions never look payable. The order can remain pending while shipping is unconfirmed, but the buyer is clearly told not to pay; once the total is final, instructions must match that order currency and amount. Decide whether the backend should reject order creation when the chosen manual method has no trusted instructions, or whether admin configuration after order creation is an accepted process.
3. Bank transfer and QRIS proofs accept only valid bounded JPG/PNG/WebP files, are buyer/order/payment scoped, and cannot be uploaded before shipping is confirmed or after payment leaves `pending`.
4. Admin approval/rejection is authoritative, checks final amount and payment/order state, records an audit event, and buyer status refresh reflects the persisted result. Repeated submissions/reviews do not create a second payment or approval.
5. A multi-seller cart creates one parent payment for the confirmed aggregate order total (including each seller's confirmed shipping), while sub-orders remain fulfillment units. Mixed-currency carts are rejected.

Current source status: IDs 1, 3, 4 and mixed-currency/ownership/retry checks have code paths, but the live instructions, Admin review, transaction safety and currency matrix still need isolated buyer/admin fixtures. No Production transaction is authorized for this audit.

### 2. DOKU payment contract (deferred)

The checked-in buyer API only accepts `manual_bank_transfer` and `manual_qris`; the active `create_order_from_cart` function only accepts those two values. `src/lib/payments/provider.ts` has a future provider interface typed for `manual | midtrans`, and its gateway result is Midtrans-specific. It is not called by the checkout route. There is no DOKU payment creation, redirect/result handling, DOKU webhook route/signature verifier, or DOKU status mapping in `main@d3a0b23`. The generic `PAYMENT_PROVIDER`, `PAYMENT_API_KEY`, and `PAYMENT_WEBHOOK_SECRET` entries in `.env.example` are empty placeholders, not an implementation or a confirmed DOKU secret contract. The manual instruction bindings (`PAYMENT_BANK_*`, `PAYMENT_QRIS_IMAGE_URL`) are also not listed in `.env.example`.

#### Acceptance matrix — DOKU (blocked until contract)

| Stage | Required acceptance | Current status |
|---|---|---|
| Method/currency selection | Owner-approved enabled DOKU channels and currency capabilities are returned by a trusted backend capability contract. Unsupported IDR/USD pairs cannot be submitted directly. | Missing; no DOKU methods are offered. |
| Payment creation | Server creates one provider transaction only against the final confirmed order amount/currency, binds it to order/payment IDs and an idempotency reference, stores the provider reference, expiry and hosted checkout URL, and returns only the approved redirect data to the buyer. Provider choice is never trusted from client input. | Missing; checkout RPC currently creates a `manual` pending payment before shipping is confirmed. No DOKU call should be made for that subtotal. Shared backend owner must define the safe post-shipping creation/compensation boundary. |
| Buyer return/redirect | Return URL may show pending/result messaging, but browser redirect alone never marks an order paid. Back navigation, refresh and abandoned checkout preserve one order/provider reference. | Missing; no DOKU callback/return route. |
| Webhook authenticity and replay | Verify the exact DOKU signature contract over the required request components; reject invalid/stale signatures, deduplicate provider event/request IDs, safely accept retries/out-of-order events and acknowledge according to DOKU's contract. Do not log secrets or raw sensitive payloads. | Missing; no DOKU webhook route or verifier. |
| State and amount reconciliation | Match provider reference, merchant invoice/order, exact final amount and currency before applying monotonic allowed payment/order transitions. A delayed or forged event cannot pay the wrong order or override refunded/expired state. | Missing; no DOKU event/status mapping. |
| Expiry/failure/refund/dispute | Map pending, paid, failed, expired, void/refund/partial-refund/dispute events; define stock reservation release, retry/new-payment behavior, reconciliation source and audit requirements. | Missing; coordinator, Finance and backend owners must approve policy. |
| Manual proof controls | DOKU payments are never marked paid from a buyer-uploaded receipt or Admin proof approval; only the verified provider event/status policy may transition them. The buyer proof form is shown only for manual methods. | Current proof route/review assumes only manual methods exist; add method guards as part of coordinated DOKU integration. |
| Sandbox validation | Run DOKU-provided simulator/test instruments and signed notification fixtures for success, pending, failed, expired, invalid signature, duplicate/reordered event, wrong amount/currency/reference, timeout/retry and refund. No settlement or Production transaction. | Blocked on sandbox merchant account, credentials, simulator access and disposable EXGARASI-dev buyer/order fixtures. |

#### Exact inputs required from DOKU/backend owners

Please provide the versioned merchant contract or approved integration spec, not credentials in chat or source code. It must identify:

1. Selected product (DOKU Checkout hosted page vs Direct API), API version/environment, activated channels, supported currencies, merchant settlement currencies, amount precision/rounding and expiry behavior for this merchant.
2. Sandbox merchant/account setup, Client ID and secret/key types, signing algorithm/canonicalization, timestamp tolerance, key rotation and secure secret-store binding names/owners. Deliver values only through the approved secret manager.
3. Payment-creation request/response schema: required order/invoice identifier, amount/currency representation, line items/metadata, request-id/idempotency rule, response payment reference, hosted URL, expiry, and safe retry semantics.
4. Success/failure/cancel/expiry return URLs and the exact public Worker notification URL per environment; who registers them in DOKU Dashboard and how changes are promoted.
5. Webhook headers/body samples for each enabled channel, signature verification procedure, unique event/request IDs, retry schedule, response/acknowledgment requirements and event lifecycle/status mapping.
6. Mapping of `provider` versus `payment_method` values; the current checkout RPC accepts manual method names only and the checked-in constraint includes `midtrans` rather than `doku`. Confirm the trusted value(s), existing-column compatibility and whether a new RPC/schema migration is required before changing the shared payment backend or migrations.
7. Approved backend operations and ownership for creating the pending provider record after shipping confirmation, persisting DOKU references, atomic payment/order transitions, event deduplication/audit, expiration/release, refund/void, disputes and reconciliation. Confirm how provider expiry fits the existing stock-reservation expiry and how failed creation releases/reuses the pending order safely.
8. Test simulator instructions, test payment instruments, signed callback fixtures and expected reconciliation outcomes, plus designated EXGARASI-dev buyer/admin accounts and cleanup owner.

DOKU's current public documentation describes a server-side Checkout payment request, sandbox and test simulator, customer return URL, and asynchronous notification URL/signature validation. These references inform the checklist but do not replace the merchant-specific approved contract: [Checkout integration guide](https://developers.doku.com/accept-payments/doku-checkout/integration-guide), [backend payment initiation](https://developers.doku.com/accept-payments/doku-checkout/integration-guide/backend-integration), [simulate payment and notification](https://developers.doku.com/accept-payments/doku-checkout/integration-guide/simulate-payment-and-notification), and [HTTP notification](https://developers.doku.com/get-started-with-doku-api/notification).

When DOKU is connected, include supported currencies and method capabilities in the approved DOKU/backend contract.

### 3. Buyer confirms receipt

The existing schema has `completed` order states, but the current buyer API has no receipt-confirmation route or buyer-authorized transactional function. Direct table updates from the Customer Portal would bypass shared authorization and audit invariants.

Please coordinate the approved transition rules (including whether every seller sub-order must be shipped/delivered, duplicate confirmation semantics, and audit fields) and provide or authorize the shared transactional backend change before a confirmation action is added.

### 4. Official WhatsApp number

Please supply the official WhatsApp number and add it to the existing runtime configuration as `EXGARASI_OFFICIAL_WHATSAPP`. Partner seller numbers are read from `stores.support_phone`; sellers without a configured public contact will show an unavailable-contact message.

### 5. Approved IDR/USD display exchange rate

`src/components/locale-provider.tsx` currently requests IDR/USD display conversion directly from `open.er-api.com` in the browser. This rate is presentation-only and is not used to create or settle orders, but the integration is outside the existing marketplace backend and has no recorded freshness/availability contract.

Please confirm an approved rate source or provide an existing backend endpoint with cache duration, update timestamp, and stale/unavailable fallback behavior. Keep listing, cart, checkout, and payment amounts denominated in the listing/order currency; never use the display conversion rate as the transaction amount.

## Verification boundary

No database migration, shared API, authentication, Seller Center, Admin Center, or deployment configuration was changed. Database-backed journeys and live payment/receipt flows require coordinator-approved integration and dedicated test identities; no customer transaction was created.

