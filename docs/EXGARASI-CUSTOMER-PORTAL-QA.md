# EXGARASI.ID Customer Portal QA Plan

## Purpose and boundary

This plan covers buyer-facing marketplace behavior from discovery through post-purchase tracking. Execute data-changing scenarios only against an explicitly isolated non-production database with dedicated test accounts and disposable listings. The database named `EXGARASI-dev` backs the Production Worker and is not approved for write-based QA. Never use Production, real customer accounts, real payment instruments, or real customer contact details for QA.

Payment-method/currency enforcement, DOKU processing, and buyer receipt confirmation require backend coordination. Vehicle orders are rejected by the active order-creation function. The Customer Portal must not treat a UI-only restriction as a security control; the backend remains authoritative for stock, ownership, payment, and order-state transitions.

## Current verification snapshot

| Gate | Result | Notes |
|---|---|---|
| Combined candidate CI | Pass | Actions #1747 succeeded on `9ebb3fde43bd8303e96bf7e6bd52d9a46378915f`; this validates the integrated code before this documentation refresh. A new exact-head run is required after the documentation updates. |
| ESLint | Pass | Source lint only on the Customer source branch; see combined candidate CI above for integrated validation. |
| TypeScript | Pass | `tsc --noEmit` |
| Unit tests | Pass | Customer source suites cover category hierarchy and selection plus order-detail ownership, snapshots, currency, image fallback, and recoverable load states. The combined candidate workflow is recorded separately; no aggregate test count is inferred. |
| Next.js build | Pass | `npm run build` on the isolated customer worktree |
| Cloudflare OpenNext build | Pass via exact-head CI | GitHub Actions run #1680 on the candidate head passed `npm run cf:build`; local Windows `npm run cf:build` still fails when esbuild spawns its service (`spawn EPERM`) |
| Local responsive browser smoke | Pass with integration limit | Homepage and mobile menu work at 320px and 375px; English switch works. Live listing cards show the expected unavailable state because local Hyperdrive/database credentials are not configured. |
| Catalog overflow recheck | Pass at checked widths | Read-only browser measurement on 2026-12-06 at 320px and 390px found `scrollWidth === clientWidth` and no element outside the document on the public catalog. At 390px the browser reserves 15px for its vertical scrollbar (`innerWidth=390`, `clientWidth=375`); this is not horizontal overflow. Local catalog fallback also had no horizontal overflow at either width, but has no live cards. |
| Customer journey E2E | Not run | Requires a demonstrably isolated non-production database, disposable buyer/seller fixtures, and cleanup plan |
| DOKU sandbox | Blocked | Contract, credentials, callback configuration, and webhook verification contract are not in the repository |
| Buyer receipt confirmation | Blocked | No buyer-authorized backend transition endpoint/function exists |

## Test data and setup

- Create one dedicated buyer, one partner seller, one Official seller fixture, and a second buyer for isolation checks.
- Prepare active in-stock products in IDR and USD, an out-of-stock product, an inactive listing, and representative vehicle and non-vehicle listings.
- Prepare a listing set that produces more than 48 search results so catalog pagination can be checked.
- Prepare a multi-seller cart fixture and separate same-currency and mixed-currency carts.
- Configure payment-proof storage for the test environment and use non-sensitive synthetic image files.
- Use manual payment only for controlled test orders until DOKU sandbox credentials and the approved contract are provided.
- Record scenario ID, environment, build/commit, timestamp, actor, expected/actual result, request/correlation ID, and cleanup. Redact tokens, addresses, phone numbers, and payment data.

## P0 — purchase safety and account isolation

| ID | Scenario | Expected result | Status |
|---|---|---|---|
| P0-01 | Anonymous user opens cart, checkout, orders, and account routes | Redirect to sign-in; callback returns to the requested Customer Portal route | Not run against backend |
| P0-02 | Buyer A requests Buyer B profile, address, cart, proof, order, or tracking IDs | No cross-account data; API returns a safe not-found/forbidden response | Not run against backend |
| P0-03 | Buyer submits another user's address ID at checkout | Order is rejected; no order, payment, or stock reservation is created | Backend E2E required |
| P0-04 | Two buyers attempt to buy the final unit concurrently | At most one order reserves the unit; the other receives a safe stock conflict | Backend concurrency test required |
| P0-05 | Buyer retries checkout with the same idempotency key | The same order is returned or safely identified; no duplicate order/payment/reservation | Backend E2E required |
| P0-06 | Vehicle is added through stale cart or direct API request | Atomic order creation rejects vehicle types; no order or inventory reservation is created | Source and read-only behavior checks only; transactional E2E still needs an isolated fixture |
| P0-07 | Buyer uploads payment proof for another buyer's order/payment | Authorization rejects it and creates no private object or proof record | Not run against backend |
| P0-08 | Buyer uploads proof while order/payment is not payable or shipping total is unconfirmed | Upload rejected; no orphan storage object remains | Not run against backend |
| P0-09 | Sign-in is rejected on Customer, Seller, or Admin host | A safe localized message appears; callback stays within the same portal. Diagnose the original rejection only from a redacted status/error code and portal host; never share credentials or tokens. | Callback/error UI is unit-tested; original login failure and authenticated sign-in E2E remain unverified |

## P1 — storefront, product discovery, and cart

| ID | Scenario | Expected result | Status |
|---|---|---|---|
| P1-01 | Homepage navigation and category entry points | All links resolve to the intended Customer Portal route; no Seller/Admin route leakage | Manual browser QA needed |
| P1-01a | Public catalog/product/store page during auth-session service failure | Public content remains browseable as anonymous; protected cart/order APIs still reject unauthenticated requests | Public session fallback unit-tested; browser check needed |
| P1-01b | Homepage live listing sections and mobile navigation | Latest approved listings and Official listings come from the active backend catalog; mobile menu reaches marketplace, categories, Official store and account actions | Responsive mobile menu verified at 320px/375px; live DB listing check needs configured backend |
| P1-02 | Search title, SKU, brand, make, and model | Relevant active, approved listings are returned; search input is bounded and parameterized | Unit/E2E coverage needed |
| P1-03 | Combine category, type, condition, stock, currency, and sort filters | Every active filter is preserved in the query and applied together | Catalog query and category-count aggregation unit tests; DB E2E needed |
| P1-04 | Navigate category/subcategory while filters are active | Other filters are preserved; pagination resets; legacy `catalog-diecast` links resolve to current child slug `diecast` | Alias and filter URL unit-tested; exact candidate CI required |
| P1-04a | Root/child category badge count and category filtering | Child and top-level compatibility badges show matching active approved listings; parent badge rolls up its active descendants; category filters return the matching listings | Regression tests cover the legacy root and child hierarchy, preserve the legacy root ID, and verify parent/child/top-level alias counts and URL selection. No write-based live-data QA was performed. |
| P1-04b | Open catalog with no category parameter or clear category filter | No category or subcategory appears selected; all eligible catalog listings remain visible; selecting All categories removes the category parameter | Regression tests cover `/catalog`, `/catalog?category=`, and clearing a canonical category URL; exact combined candidate CI required |
| P1-05 | Browse more than 48 results | Next/previous navigation exposes all result pages without losing filters | Implemented; DB/browser E2E needed |
| P1-06 | Price sort without choosing a currency | Sort falls back to newest; prices from IDR and USD are never compared as one numeric scale | Covered by catalog query tests |
| P1-07 | Unknown filter values and malformed page numbers | Values fall back safely; no SQL error or reflected markup | Covered by catalog query tests |
| P1-08 | Add available product at quantities 1, 20, 0, decimal, and above available stock | Valid quantity succeeds; invalid or excessive quantity is rejected; stock remains consistent | Backend E2E required |
| P1-09 | Listing becomes inactive or stock changes after being added | Buyer sees a recoverable message and cannot place an invalid order | Checkout API is authoritative; browser E2E needed |
| P1-10 | Mix IDR and USD listings in one cart | Checkout is blocked with clear guidance; a same-currency cart remains purchasable | Backend-backed UI E2E needed |
| P1-11 | Empty cart opens checkout | Buyer receives a clear empty-cart state and a direct catalog path | Manual browser QA needed |
| P1-12 | More than one seller is represented in a single cart | One parent checkout creates the expected seller sub-orders and correct per-seller fulfillment records | Backend E2E required |

## P1 — checkout, payment, and order lifecycle

| ID | Scenario | Expected result | Status |
|---|---|---|---|
| P1-13 | Save, select, edit, and remove buyer addresses | Only the authenticated buyer can manage their own addresses; invalid required fields are rejected | Backend E2E needed |
| P1-14 | Place order with manual bank transfer and QRIS | Only configured methods are offered; order uses the selected supported method and source currency | Backend E2E needed |
| P1-15 | Select a payment method unsupported for the cart currency, or submit DOKU before adapter configuration | Checkout hides/rejects unsupported method-currency pairs; no pending payment is presented as payable | QRIS is hidden for USD in Customer Portal; backend currency guard and bank-transfer USD support still need confirmation |
| P1-16 | Payment instructions are missing or partially configured | UI explains unavailable instructions; no fabricated account/QR data is shown | Manual/browser check needed |
| P1-17 | Upload valid and invalid payment proof (wrong signature, unsupported type, oversized, empty) | Only valid bounded image data is accepted; rejection creates no persistent proof/object | Unit + storage E2E needed |
| P1-18 | Submit a second proof while one is pending | Duplicate pending proof is rejected and previous proof remains attached | Backend E2E needed |
| P1-19 | Admin marks payment paid or rejected | Buyer sees the persisted payment state after refresh; no client-side state can override it | Coordinated role E2E needed |
| P1-20 | Seller ships only one seller sub-order | Parent and sibling sub-order states remain accurate; tracking is shown for the shipped parcel only | Multi-seller backend E2E needed |
| P1-20a | Buyer opens an order detail | Each line shows checkout snapshots (title, SKU, condition, quantity, unit price, total, store and sub-order); current listing image is labeled as current, with a missing-image fallback. The API returns only the authenticated buyer's order. | Unit/source checks and combined CI pass; authenticated browser/RLS E2E needs an isolated buyer/order fixture. The schema has no immutable image snapshot. |
| P1-21 | Tracking events are absent, duplicated, or out of chronological order | Empty state is clear; persisted events render in chronological order and do not duplicate | Browser/data fixture needed |
| P1-22 | Buyer confirms receipt | Only allowed after all required sub-orders are delivered; repeated confirmation is idempotent and audited | Blocked on approved backend transition |
| P1-23 | Cancel, refund, partial refund, expiry, and payment failure | Customer sees only backend-confirmed states and the correct next action | State policy/backend contract required |

## P1 — seller contact and vehicle listing special flow

| ID | Scenario | Expected result | Status |
|---|---|---|---|
| P1-24 | Partner listing has a configured `stores.support_phone` | WhatsApp link targets that listing's seller with a safe, encoded message | Helper unit tests pass; browser check needed |
| P1-25 | Seller contact is missing, malformed, or too short | No invalid WhatsApp link; UI gives a clear unavailable-contact state | Helper unit coverage partial |
| P1-26 | Official listing and store profile | Official listings link to the Official store page; contact uses the Official runtime binding, never a partner seller number | Official store route implemented; number configuration and browser check needed |
| P1-27 | Vehicle listing detail and stale cart checkout | Vehicle attributes/direct-contact are visible; add-to-cart is absent; atomic order creation rejects stale/direct vehicle carts | UI and live function guard verified; transactional E2E still needs fixture |

## P2 — localization, currency, accessibility, and resilience

| ID | Scenario | Expected result | Status |
|---|---|---|---|
| P2-01 | Switch Indonesian/English across home, catalog, product, cart, checkout, orders, and tracking | Labels, errors, empty states, form validation, dates, and navigation use one selected language | Catalog filter labels and accessible names are unit-tested in both locales; full browser audit needed |
| P2-02 | Display IDR and USD listings and change display currency | Stored order/listing currency is never silently changed; totals and payment instructions use transaction currency | Manual E2E needed |
| P2-03 | Exchange-rate provider is slow, unavailable, malformed, or stale | Native price remains visible; converted value is clearly unavailable or uses an approved cached backend rate | Current browser calls external rate provider; integration decision needed |
| P2-04 | View at widths 320, 360, 390, 768, 1024, and 1440 px | No horizontal overflow or obscured primary action; forms and tracking remain usable | Catalog checked in browser at 320px and 390px on 2026-12-06: no horizontal overflow reproduced on public page or local fallback. 360/768/1024/1440px and forms/tracking still need device/browser QA. |
| P2-05 | Keyboard-only use, focus order, screen reader names, contrast, and reduced motion | All actions are reachable, focus is visible, controls have localized accessible names, and status is not color-only | Accessibility audit needed |
| P2-06 | Slow network, API 401/409/500, and retry | Loading/error states are understandable; retries do not duplicate orders or proofs | Browser/API E2E needed |
| P2-07 | Long seller, product, address, and tracking values | Layout remains readable on mobile; long untrusted text does not overflow or execute as markup | Browser/security QA needed |
| P2-08 | Refresh order detail after payment or tracking updates | Latest server state is shown without stale cache; initial and refresh failures show a retry path | `no-store` and retry states have local coverage; authenticated browser E2E needed |
| P2-09 | Browse order history beyond the first page and switch Indonesian/English | All orders remain reachable in 20-row pages; dates and amounts use the chosen language while retaining each transaction's original currency | Parser, page-window, and currency formatter unit tests pass; authenticated browser/data E2E needed |

## Release gate

Do not mark the Customer Portal Definition of Done complete until P0 purchase-safety scenarios pass against an explicitly isolated non-production database, all customer-owned P1 scenarios pass, approved backend scenarios pass with the coordinating owners, and E2E evidence plus cleanup are recorded. `EXGARASI-dev` is not approved for write-based QA because it backs the Production Worker. Unit/build success does not certify payment, stock, multi-seller, ownership, or tracking integration.

