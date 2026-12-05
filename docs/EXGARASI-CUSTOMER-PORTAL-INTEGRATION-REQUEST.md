# Customer Portal — Integration Requests

Branch: `codex/customer-portal`

Base: `main` at `4e4da2514ffbf53b70c44366b0554024a71753af`

## Implemented within Customer Portal ownership

- Catalog filters for product type, condition, stock availability, and price order use the existing catalog database query.
- Product detail uses the existing `stores.support_phone` as the partner seller WhatsApp contact. Official listings read `EXGARASI_OFFICIAL_WHATSAPP` from runtime configuration; no official number is present in the checked-in configuration.
- Vehicle details use a direct-contact presentation and do not render an add-to-cart action.
- Order history shows payment state alongside order and per-store fulfillment state. Existing order detail continues to show tracking number and tracking events.
- Homepage latest and Official sections read active, approved listings from the existing database; the mobile navigation exposes marketplace and account routes.
- Public store pages now support the seeded EXGARASI Official store and use its dedicated `EXGARASI_OFFICIAL_WHATSAPP` binding; Official product pages link to that store page.
- Customer checkout hides QRIS for USD orders. This is a presentation guard only; the trusted backend must enforce the final payment-method × currency matrix.

## Requests requiring coordinator/backend integration

### 1. Keep vehicle listings out of marketplace checkout

The customer UI will not add a vehicle to the cart, but existing customer cart and checkout APIs remain capable of receiving an old or manually constructed vehicle cart. The shared API/backend is outside this workstream's change authority.

Please coordinate an owner-approved change to `src/app/api/cart/items/route.ts`, `src/app/api/checkout/route.ts`, and the existing `create_order_from_cart` database function so vehicle product types (`cars`, `motorcycles`, `bicycles`, `scooters`) are rejected at both cart and atomic order creation. This closes bypasses from stale carts and non-UI clients. No API or migration change was made in this branch.

### 2. Payment-method × currency policy

The portal now offers manual QRIS only for IDR and keeps bank transfer available for IDR/USD. The shared checkout function and payment-instruction API still do not enforce currency-specific capabilities, and bank-transfer instructions do not declare their settlement currency.

Please confirm whether bank transfer supports USD and expose the approved method/currency capabilities through the trusted backend. Reject unsupported pairs before order/payment creation. DOKU remains a separate deferred integration below.

### 3. DOKU payment contract (deferred)

The checked-in backend supports manual bank transfer and manual QRIS. `src/lib/payments/provider.ts` describes a future provider boundary but has no DOKU adapter or DOKU webhook verification. Payment environment values are placeholders, and no DOKU contract/specification is present in the repository.

Please provide the approved DOKU contract and sandbox configuration, including payment creation/redirect fields, signature verification, webhook event/state mapping, idempotency/reference rules, IDR/USD support, expiry, refund/reconciliation behavior, and the owner-approved callback URLs. Do not enable real payment traffic until the adapter and callbacks are reviewed against that contract.

When DOKU is connected, include supported currencies and method capabilities in the approved DOKU/backend contract.

### 4. Buyer confirms receipt

The existing schema has `completed` order states, but the current buyer API has no receipt-confirmation route or buyer-authorized transactional function. Direct table updates from the Customer Portal would bypass shared authorization and audit invariants.

Please coordinate the approved transition rules (including whether every seller sub-order must be shipped/delivered, duplicate confirmation semantics, and audit fields) and provide or authorize the shared transactional backend change before a confirmation action is added.

### 5. Official WhatsApp number

Please supply the official WhatsApp number and add it to the existing runtime configuration as `EXGARASI_OFFICIAL_WHATSAPP`. Partner seller numbers are read from `stores.support_phone`; sellers without a configured public contact will show an unavailable-contact message.

### 6. Approved IDR/USD display exchange rate

`src/components/locale-provider.tsx` currently requests IDR/USD display conversion directly from `open.er-api.com` in the browser. This rate is presentation-only and is not used to create or settle orders, but the integration is outside the existing marketplace backend and has no recorded freshness/availability contract.

Please confirm an approved rate source or provide an existing backend endpoint with cache duration, update timestamp, and stale/unavailable fallback behavior. Keep listing, cart, checkout, and payment amounts denominated in the listing/order currency; never use the display conversion rate as the transaction amount.

## Verification boundary

No database migration, shared API, authentication, Seller Center, Admin Center, or deployment configuration was changed. Database-backed journeys and live payment/receipt flows require coordinator-approved integration and dedicated test identities; no customer transaction was created.
