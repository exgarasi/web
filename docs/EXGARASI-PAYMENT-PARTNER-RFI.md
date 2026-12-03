# EXGARASI payment partner decision brief

**Status: candidate evaluation only — no provider selected, no merchant onboarding, no credentials, and no payment integration enabled.**

## Why a payment partner is a prerequisite

Bank Indonesia describes PJP activities including administration of sources of funds, payment initiation/acquiring, and remittance. EXGARASI must not assume that an internal database balance is equivalent to a legally permissible stored-value product or that a payment gateway's ordinary merchant balance can be used as a customer wallet. The actual funds flow, custody, refund, hold, and forfeiture model needs written confirmation from the provider and Indonesian legal/compliance review.

## First candidate to evaluate: Xendit xenPlatform

Reasons to request a discovery call:
- Public marketplace materials describe merchant onboarding/KYC, payment collection, routing/splitting, transfers, refunds, and marketplace fee workflows.
- Public Split Payments documentation describes routing a payment between master and sub-accounts after settlement, including marketplace examples.

Important limitation:
- Public documentation for split payments does **not** prove that Xendit supports a buyer stored-value wallet, a ring-fenced customer balance, auction deposit locks, dispute holds, or forfeiture to platform suspense in the exact model EXGARASI wants.
- These capabilities must be confirmed contractually and in writing for EXGARASI's business model and merchant entity before implementation.

## Other candidates

Midtrans and DOKU may be invited to the same RFI. Evaluate their current Indonesian acquiring/payment permissions and the exact marketplace/submerchant, refund, payout, reconciliation, and customer-funds features offered under the proposed contract. Do not select based on payment method count or a generic payment-gateway label.

## Mandatory provider RFI checklist

1. Is the provider currently authorized by Bank Indonesia for the exact payment activities used in the proposed funds flow? Provide the legal entity name, license/category, and permitted activities.
2. Can EXGARASI operate a buyer-funded balance that persists across purchases and auctions? If yes, whose legal name issues/maintains the balance and who holds the funds?
3. Can a portion of a buyer's balance be reserved/locked for an auction and released to the same buyer after losing/cancellation?
4. Can the winning buyer's deposit be applied to the winning order without a second charge?
5. Can a non-paying winner's deposit be forfeited under explicit auction terms? Which account receives it, who is legally entitled to it, and what accounting/tax treatment applies?
6. Can a disputed amount be held while the case is reviewed? What are the maximum hold duration and evidence requirements?
7. Which payment methods support top-up, refunds, and outbound transfers? What are settlement times, fees, limits, chargeback risks, and minimum payout values?
8. Are refunds and transfers supported through API with signed webhooks, stable references, idempotency, and reconciliation exports?
9. Can the provider support marketplace KYC for Seller partners and payout routing without EXGARASI taking custody of Seller proceeds?
10. What contractual restrictions apply to auction deposits, stored funds, expired balances, inactivity, and platform termination?

## Go-live acceptance evidence

- Written provider confirmation for the complete flow diagram, including top-up, customer funds custody, deposit reserve/release, winning-order credit, refund, dispute hold, and forfeiture.
- Signed merchant agreement and fee schedule.
- Current BI licensing verification for the contracting legal entity and relevant activities.
- Legal/compliance and accounting sign-off on customer disclosures, custody, safeguarding, unclaimed/forfeited funds, taxes, and complaints.
- Successful sandbox proof for payment creation, signed webhook verification, duplicate/replayed webhook handling, refund, transfer, and reconciliation.
- Production credentials are configured only after owner approval and stored as encrypted secrets, never committed to Git.

## Public references

- Bank Indonesia — PJP licensing overview: https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/perizinan/default.aspx
- Xendit — Marketplace solution: https://www.xendit.co/id/solusi-marketplace/
- Xendit — Split payments documentation: https://docs.xendit.co/docs/split-payments
- DOKU — finance and settlement documentation: https://docs.doku.com/get-started/manage-business/manage-finances

