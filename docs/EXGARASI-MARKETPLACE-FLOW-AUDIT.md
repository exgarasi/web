# EXGARASI Marketplace Flow Audit — Stage 3

**Date:** 2026-11-30  
**Branch:** `release/main-consolidated-2026-11-30`  
**PR:** #27  
**Mode:** Source-only. No merge, deployment, migration execution, Production data writes, real payment, or customer email.

## Buyer

- Public catalog only returns active listings from active stores with approved product moderation.
- Cart GET/POST/PATCH/DELETE is authenticated and scoped to the current buyer; item quantities are checked against available stock.
- Checkout reads only the buyer's addresses and active cart; order creation is delegated to the atomic `create_order_from_cart` database function with an idempotency key, inventory locks, stock reservations, and manual bank-transfer/QRIS methods.
- Payment proof upload is private, bounded before multipart parsing, buyer/order/payment scoped, and holds order/payment row locks while creating the proof record.
- Buyer order detail reads only the authenticated buyer's order. It includes payment review state, sub-orders, shipment, and tracking events.
- Added `/orders` for up to 100 recent orders, with per-store sub-order status and tracking summary. Added navigation from the account header and dashboard.
- Buyer order detail refreshes order/payment/tracking state every 30 seconds. The manual refresh action remains available.

## Seller

- Seller dashboard requires active account and seller role. Store and listing queries are scoped to owned/member stores.
- Added `/seller/listings` for listing status, moderation state, price, physical/reserved/available stock. Dashboard links to product/stock and order/fulfillment workspaces.
- Listing creation uses the existing database RPC and starts in draft/pending moderation; Seller cannot self-publish.
- Inventory adjustments use the existing audited RPC and prevent decrement below reserved stock.
- Seller order workspace lists only orders for stores the current user owns or has a permitted fulfillment role in.
- Fulfillment progression remains one-way: `awaiting_fulfillment → processing → ready_to_ship → shipped`; the database function checks paid state and store membership/role.
- Fixed the shipped-state UI: adding another tracking event now calls a dedicated endpoint/RPC instead of incorrectly trying a repeated `shipped → shipped` status transition.
- Migration `0035` now includes `app_seller_add_tracking_event`; it checks paid order, shipped sub-order, store membership/role, shipment existence, and writes an audit event.

## Admin

- Seller verification queue and decision endpoint already use the Admin permission guard and database review RPC. The live review function requires verification document evidence and a rejection note.
- Payment review supports shipping amount confirmation and manual proof approve/reject with row locks and audit logs.
- Admin catalog now shows moderation state and provides approve/reject controls.
- New migration `0037_admin_listing_moderation.sql` adds an audited `SECURITY DEFINER` moderation RPC. It checks Admin role, pending state, active store, and at least one listing image before publishing. Execute is restricted to `exgarasi_app`.
- Added Admin order oversight page `/admin/orders`, protected by `orders.read`. It is intentionally read-only; cancellation/refund policy is not assumed or invented.

## Status synchronization

The database is the single source of truth:
1. Admin payment approval marks payment paid and order paid.
2. Existing payment trigger moves sub-orders from `pending_payment` to `awaiting_fulfillment`.
3. Seller fulfillment RPC changes the relevant sub-order status and recalculates the parent order status:
   - all shipped/completed → `shipped` (or `completed` when all completed);
   - some shipped/completed → `partially_shipped`;
   - otherwise → `processing`.
4. Seller tracking updates append `tracking_events` against the shipment.
5. Buyer order detail and history read the same persisted parent/sub-order/shipment/event records; detail refreshes every 30 seconds.

## Important limitations / release gates

- Migrations `0035` and `0037` are source-only and have not been applied. Seller fulfillment and Admin listing moderation will not be operational against the connected database until migration history reconciliation and explicit approval are complete.
- Database migration reconciliation remains blocked by managed history (35 entries) vs application ledger (27), missing original `0000` source, and the `0034` ledger mismatch. Do not replay historical migrations.
- The connected Supabase project is labelled `EXGARASI-dev`, while the Production Worker Hyperdrive targets it. Confirm the database identity before any write.
- Admin order page is read-only; no seller/admin cancellation, refund, delivery-completion, or dispute policy has been assumed.
- Payment methods remain manual bank transfer and manual QRIS. No payment gateway or automated courier integration was introduced.
- Seller bulk CSV persistent import remains blocked pending secure rewrite.
- No live Buyer/Seller/Admin transactional E2E has been performed. CI/unit tests do not prove live Production runtime behavior.

## Release safety

No migration was applied, no database policy/grant was changed, no Production data was written, no merge/deployment was performed, and no new paid infrastructure was created.
