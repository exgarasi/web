# EXGARASI.ID — Implementation Status

**Updated:** 2026-12-02

## Progress

| Area | Status | Evidence / remaining work |
|---|---|---|
| Repository and release | Partial | PR #40–#45 merged; PR #45 code deployment and PR #44 documentation deployment completed successfully on the existing Worker, each active at 100%. PR #44 CI #1376 passed. |
| Authentication and email | Source present | Email/password and session flows exist; runtime OAuth, verification, reset and provider delivery are not live-verified. |
| Buyer/cart/checkout | Source present | Core flow exists; transaction ownership, retries, stock contention and browser regression coverage remain incomplete. |
| Seller/catalog/SKU | Partial | Read-only seller CSV export is live with owner/manager/catalog membership checks. Persistent bulk import and shipment DB functions depend on unreconciled migrations. |
| Listing image security | Partial | Streamed body/file caps and PNG/JPEG/WebP header dimension limits (8,000 px/side, 16 MP) are live. Full pixel decode/re-encode validation remains open. |
| Payment proof and seller verification uploads | Released, partial | PR #45 adds the streaming cap before seller-document parsing and dimension limits to proof/document images; CI and Production deployment passed. Full pixel decoding remains open. |
| Admin | Source present | Catalog and payment/seller review controls exist; role coverage and operational workflows need verification. |
| Catalog availability | Released | Database failure displays an unavailable state instead of an empty catalog. |
| Marketplace/locale/currency | Partial | Official/partner, IDR/USD and Indonesian/English source exists; pricing and UI journey validation remain. |
| LIVE LELANG | Incomplete | Database objects exist, but no application auction routes/UI/atomic bid service on `main`. Rules require 180-second repeated anti-sniping and 24-hour winner payment. |
| Infrastructure | Partial | Existing Worker deployment for PR #45 verified at 100%; homepage, catalog and database health HTTP smoke checks pass. Supabase migration history remains unresolved. |
| Release readiness | Partial | Upload/body/dimension limits, dependency patches, catalog fallback and seller export deployed. Basic public smoke checks pass. Full marketplace is not certified; migration reconciliation, role/E2E tests, auctions and provider journeys remain open. |

## Next actions

1. Keep remaining local changes synchronized through reviewed branches based on current `main`.
2. Reconcile 43 managed migration entries against 27 application ledger rows and verify recovery evidence before any schema operation.
3. Complete non-customer role, transaction and browser regression tests.
4. Add full image decode/re-encode validation without adding paid services.
5. Implement auction settlement only after existing grants/policies and unresolved business rules are verified.
6. Verify live provider flows through existing Production configuration without customer email, payment, or data changes.
