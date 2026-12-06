# Customer Portal — Integration Requests

Branch: `codex/customer-order-detail-items`

Base: `main` at `c575b4f86bbbfedef1227b193459b9b40ab41abc`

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

### 2. DOKU payment contract (deferred)

The checked-in backend supports manual bank transfer and manual QRIS. `src/lib/payments/provider.ts` describes a future provider boundary but has no DOKU adapter or DOKU webhook verification. Payment environment values are placeholders, and no DOKU contract/specification is present in the repository.

Please provide the approved DOKU contract and sandbox configuration, including payment creation/redirect fields, signature verification, webhook event/state mapping, idempotency/reference rules, IDR/USD support, expiry, refund/reconciliation behavior, and the owner-approved callback URLs. Do not enable real payment traffic until the adapter and callbacks are reviewed against that contract.

When DOKU is connected, include supported currencies and method capabilities in the approved DOKU/backend contract.

### 3. Buyer confirms receipt

The existing schema has `completed` order states, but the current buyer API has no receipt-confirmation route or buyer-authorized transactional function. Direct table updates from the Customer Portal would bypass shared authorization and audit invariants.

Please coordinate the approved transition rules (including whether every seller sub-order must be shipped/delivered, duplicate confirmation semantics, and audit fields) and provide or authorize the shared transactional backend change before a confirmation action is added.

### 4. Official WhatsApp number

Please supply the official WhatsApp number and add it to the existing runtime configuration as `EXGARASI_OFFICIAL_WHATSAPP`. Partner seller numbers are read from `stores.support_phone`; sellers without a configured public contact will show an unavailable-contact message.

### 5. Approved IDR/USD display exchange rate

`src/components/locale-provider.tsx` currently requests IDR/USD display conversion directly from `open.er-api.com` in the browser. This rate is presentation-only and is not used to create or settle orders, but the integration is outside the existing marketplace backend and has no recorded freshness/availability contract.

Please confirm an approved rate source or provide an existing backend endpoint with cache duration, update timestamp, and stale/unavailable fallback behavior. Keep listing, cart, checkout, and payment amounts denominated in the listing/order currency; never use the display conversion rate as the transaction amount.

### 6. Immutable product image in order history

The existing `order_items` rows preserve the product title, SKU, condition, unit price, quantity, and line total at checkout, but do not preserve the listing image key/version. Customer order detail now displays those stored snapshots and, when available, the current image attached to the original listing. That image may change after purchase or become unavailable.

Please coordinate an approved immutable image snapshot contract for future orders (including how long the referenced object must be retained and whether a copied object key or immutable media version should be stored). This requires a shared order-creation/schema change; Customer has not changed migrations, the checkout RPC, or payment backend.

## Verification boundary

No database migration, shared API, authentication, Seller Center, Admin Center, or deployment configuration was changed. Database-backed journeys and live payment/receipt flows require coordinator-approved integration and dedicated test identities; no customer transaction was created.
