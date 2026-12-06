# Seller Center — contract and QA handoff

Status on current `main@d3a0b2302ebaee8e4c4a5b63c848ef0dfabf4c00`.

## Available Seller workflows

- Invitation-based seller access, verification status, store profile, WhatsApp contact, and store logo.
- Vehicle and catalog listings: create, edit, archive, upload photos, and adjust inventory.
- CSV template, preview, export, and create-only import with bounded file/row counts and validated catalog media.
- Seller order queue with status filtering and pagination; fulfillment and manual tracking updates.
- Sales snapshots and read-only transaction/payout history. No available/held balance or seller payout request is presented as operational.

## Read-only QA note

A read-only audit queried the database backing the Production Worker; no writes, fixtures, transactions, or migrations were performed.

The current application code and repository CI were reviewed. Exact authenticated Seller E2E remains outstanding; it requires a dedicated isolated test environment with a disposable seller account and paid sub-order fixture. Do not create test orders or change fulfillment in Production.

## Contracts needed from owners

### Payment and settlement

Provide an authorized balance and payout contract, including available/held amounts, payout request/status, gateway fees, and reconciliation behavior. Settlement must remain independent per sub-order after customer confirmation; commission follows Seller → Category → Global; the seller bears gateway fees; existing transaction commission snapshots must not be recalculated.

### Catalog and inventory backend

Confirm a stable category identifier contract that validates the exact active Buyer catalog category and automotive/root policy. Confirm the server-side write privileges and environment parity. Any bulk update contract must preserve reserved stock; the Seller CSV workflow remains create-only until that contract is approved. Existing listing edits must reject stock below reserved quantity.

### Seller access and store visibility

Confirm that seller onboarding remains invitation-only or provide an approved shared-auth registration and verification flow. Define who may change store activation and product visibility; seller UI must not bypass Admin approval.

### Product variants

Define the API and data contract for per-variant SKU and inventory before adding variant controls. The current Seller form models one SKU and stock quantity per listing.

### Order cancellation and carrier integration

No Seller reject/cancel or refund action should be exposed until policy, stock-release behavior, and payment ownership are agreed. Carrier webhooks require a selected provider, signature verification, event mapping, idempotency, and retry rules. The current workflow uses manual tracking updates.

## Release gates

- Keep this document and any dependent feature work Draft until the relevant owners confirm their contracts.
- Run authenticated E2E only in an isolated non-Production environment.
- Do not replay or reconcile database migrations from Seller Center.
- Do not deploy or write Production data as part of Seller contract QA.
