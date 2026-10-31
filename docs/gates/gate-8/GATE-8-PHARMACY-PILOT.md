# Gate 8 Pharmacy Hub 01 Pilot - Greater Noida West

FIRST_REAL_PILOT_READY=NO
PHARMACY_SPECIFIC_FIRST_ORDER_LOOP=BLOCKED
GATE_8=OPEN

Scope is the CURRENT certified release, not adjacent dirty/unreleased product code. Direct evidence: src/whatsmedi/provider-experience/composer.ts PHARMACY composition explicitly lists Prescription orders, Inventory, Fulfilment and Payments as unavailable. src/whatsmedi/medcaregpt/healthcare-adapters.ts InMemoryPharmacyDirectory ignores medicine for stock purposes and only resolves eligible directory records. healthcare-action-handlers.ts exposes pharmacySearch, not pharmacy order creation/payment/dispensing. Slot/reservation provider requests in 20261003120000_whatsmedi_gate5_supply.sql are clinic/remote service scheduling, not pharmacy stock or delivery orders.

## G8.3 Eighteen-Stage Gap Map

| Item | Classification | First-Order Implication |
|---|---|---|
| 1. Demand capture | PARTIAL | Generic consent-governed care-request entry/CRM exists and executed; usable pharmacy intake case UI not implemented |
| 2. Prescription/list intake | MISSING_BLOCKING | Secure scoped prescription/list reference and line-item case linkage absent; generic chat media is not a verified pharmacy intake/release workflow |
| 3. Identity + consent | READY_NOW_GENERIC | Real local canonical identity and purpose/evidence consent proved; pharmacy purpose, actual patient consent and controlled reviewer must be captured before a real order |
| 4. Pharmacist verification | MISSING_BLOCKING | Generic owner/human-review is not pharmacist-controlled dispensing. Need qualified-reviewer attestation, non-bypassable release gate and approved scope/exclusions |
| 5. Product/stock availability | MISSING_BLOCKING | Directory does not prove inventory. First order can use pharmacist stock attestation; no inventory-sync engine needed |
| 6. Quote | MISSING_BLOCKING | No pharmacy order lines/quantities/prices/versioned quote; actual pharmacist quote plus evidence required |
| 7. Customer confirmation | PARTIAL | Generic action explicit-confirmation tests pass; quote-specific acceptance/actor/version not persisted as an order |
| 8. Payment | EXTERNAL_DEPENDENCY | Payments unavailable. Separately approved manual collection/COD plus receipt/reconciliation can avoid a gateway build; unknown is not paid |
| 9. Pick/pack | EXTERNAL_DEPENDENCY | Licensed pharmacy operator performs it; system needs attributed order-status/evidence, not invented automatic fulfilment |
| 10. Delivery orchestration | EXTERNAL_DEPENDENCY | Pre-agreed human courier/provider path; no live courier credentials or automatic order created |
| 11. Dispatch/tracking | MISSING_BLOCKING | Minimum manual dispatch/status/reference linked to the order; no delivery integration required for one order |
| 12. OTP/proof of delivery | POST_PILOT_AUTOMATED_OTP | Auth handoff token is NOT delivery proof. Minimum explicit receiver/provider evidence can be manual; automated OTP is not necessary for first-order scope |
| 13. Delivery verification | MISSING_BLOCKING | Attributed evidence and verification must exist before counting a real loop complete |
| 14. CRM/order history | PARTIAL | Contact/journey/audit history present; canonical pharmacy order/line-item/payment/delivery linkage missing |
| 15. Health Orbit update | PARTIAL | Synthetic care timeline update executed; only appropriate consented, attributed order/outcome events should be added, not inferred clinical benefit |
| 16. Refill/repeat engine | POST_PILOT | Manual consented follow-up/next task exists. Automatic medicine refill not implemented or necessary for first order |
| 17. Exception/refund/cancellation | PARTIAL | Generic failed/cancelled/idempotent operations exist; order/payment uncertainty, refund authority/evidence and cancellation reconciliation missing |
| 18. Audit/compliance trail | PARTIAL | Durable canonical generic audit proved; end-to-end pharmacist approval/quote/payment/POD evidence and intervention counts need order linkage |

## Minimum First-Order Build, Not Implemented Here

1. One tenant-scoped pharmacy case/order vertical slice using existing auth/CRM/audit: secure prescription/list reference, subject/consent, immutable/versioned order lines and quote, order ID, state and owner. A small working intake/queue/action surface is required; the existing patients empty-state button is not a workflow.
2. Pharmacist-controlled verification/release boundary: verified reviewer, approval/rejection evidence and explicit medicine scope/exclusions. The pharmacy_staff seed has read-only operational permissions; neither PHARMACY label nor owner/admin role is proof of qualification. Require separately reviewed role/permission policy; do not bypass consent or dispense prohibited/banned medicines.
3. Record stock attestation -> quote -> customer acceptance -> manual payment/COD reconciliation -> pick/pack -> dispatch -> verified delivery. Preserve uncertain/rejected/cancelled states and idempotency; never mark external success from a staff click alone.
4. Link all approved actions/evidence to canonical account, order/loop ID, actor and time. Reuse generic timeline/audit/CRM follow-up where appropriate; record manual exception ownership and founder intervention. No automatic clinical inference/refill.

This is a bounded proposed backlog, NOT authorization for a new pharmacy subsystem, schema change, deployment, production user/order, paid integration or medication delivery. First synthetic acceptance proof must include wrong tenant, wrong reviewer, missing consent/prescription/stock/quote acceptance, replay and uncertain payment/delivery. No external credentials invented. An approved manual external payment/courier bridge is the smallest option; a gateway/stock-sync/delivery platform is not required for the first controlled order.

## External Prerequisites

Identified licensed pharmacy/qualified pharmacist and regulatory/compliance sign-off for the bounded medicine scope; participation/stock/packing agreement in Greater Noida West; known consenting user; secure document handling; actual quote, agreed collection method/courier/POD and exception owner. These were not verified through production personal/application records. Explicit user approval required for the specific real order, production writes, payment and any live healthcare messaging. No first real order is authorized by this readiness request.

## G8.6 Unit Economics Support

| Measurement | Classification | Existing Model / Gap |
|---|---|---|
| ORDER_VALUE | MISSING | No validated pharmacy line-item quantity/price/total ledger |
| COGS | MISSING | Actual purchase/invoice cost linkage absent |
| GROSS_MARGIN | MISSING | Requires order value and attributable COGS |
| DISCOUNT | MISSING | No pharmacy quote/discount allocation |
| PAYMENT_COST | MISSING | No reconciled collection fee |
| DELIVERY_COST | MISSING | No actual delivery-cost evidence |
| COMMISSION | MISSING | No pharmacist/network commission ledger |
| REFUND | MISSING | No order-linked reconciled refund |
| CONTRIBUTION_MARGIN | MISSING | Requires complete actual variable costs/refunds, not an invented value |
| CAC | MISSING | No attributable acquisition-spend/order linkage |
| REPEAT_ORDER | PARTIAL | Canonical person/account and generic repeated journeys support attribution; pharmacy completed-order model absent |

JSON metadata could hold future values but is not implemented validated financial capture. Provider ledger_financial currently reports no_attributable_evidence and revenueInfluenced is unsupported (20260926121000 foundation migration). Minimum first-order capture: actual line totals, discount, purchase-cost reference, collected/refunded amount, payment/delivery cost and commission, currency and evidence source; unknown stays unknown. Derive margins only from complete reconciled inputs. CAC can wait until paid acquisition; no prices/profitability claims invented.

NEXT_SINGLE_EXECUTION_BATCH=Approve and implement only the isolated pharmacy first-order vertical slice plus minimum event/intervention linkage; prove one synthetic order and its denial/uncertainty paths. No production rollout/real order in that batch without separate approval.
