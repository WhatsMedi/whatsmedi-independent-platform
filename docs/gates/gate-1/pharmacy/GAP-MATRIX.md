# Pharmacy G1 gap matrix — 2026-10-07

## Continuation resolution

**G1 CLOSED locally; hosted migration APPROVAL REQUIRED.** The original matrix below records the starting gaps, not the current verdict. Its exact pre-continuation copy is retained in `evidence/continuation-20261007/prior-GAP-MATRIX.md`.

| G1 blocker | Resolution / evidence |
|---|---|
| Durable persistence | New local-only migration; authoritative PostgreSQL command service; 2 committed orders read from an independent process after releasing the writer. |
| Verified pharmacist | Persisted member + canonical profile/account + credential + pharmacy assignment; wrong pharmacy, staff, unverified, inactive and revoked assignment denied, including use of stale application authorization. |
| Persisted consent | Six distinct purposes with source/version/timestamps/withdrawal/expiry; G1 privacy and prescription_processing checks fail for missing, withdrawn, expired, wrong purpose and wrong person. Caregiver grant revocation is rechecked. |
| Persisted compliance | Versioned sourced account rules, effective/review timestamps; no caller Rx classification trusted; BLOCK prevents progression; changed rule versions require review rather than silently updating a sent quote. |
| Remaining contracts | Added canonical-contracts.ts; pharmacy licence/documents/assignment, address, caregiver binding, request/quote/order items, invoice/payment/delivery, refill, support and QR/event contracts. Addresses, refill and support have durable service proof; caregiver references existing medication_action authorization. |
| Persistent golden domain proof | Pharmacy creation/verification/activation via services, canonical customer resolution, consent, private Rx reference, review, stock, quote, approval, order, pick/final verification/invoice/pack/delivery/completion, refill/support, fresh reorder review and second completed order. |
| RLS/isolation | Bidirectional authenticated-role READ/WRITE tests across 9 protected table groups; additional same-account pharmacy and same-pharmacy customer isolation; direct workflow RPC denied to authenticated SQL role. Quotes are protected nested request records. |
| Regression/evidence | Final foundation 273 pass; existing safe suite 155 pass/5 skip; prior local Gate 2/4/5/security 44 pass; typecheck/lint/format/build pass. Logs and closure in continuation evidence. |

**Deferred to their assigned Gates:** browser/PWA UI, self-onboarding document upload and QR scan producers, refill scheduling/management UI, AI assistance, physical Storage/signing/MFA/rate limits, hosted/PostgREST verification, production observability/recovery, and the real pilot. No new migration has been applied to hosted Supabase.

## Original audited starting matrix

Audit sources: identity types/service/repositories; health-context authorization and purpose contracts; Health OS types/projection; operational account authorization; provider composition; operational-spines and one-value-foundation migrations; historical Gate 1 closure; safe regression configuration. Existing provider PHARMACY composition explicitly marks prescription orders, fulfilment and payments unavailable.

Classifications describe the audited starting point; final coverage is recorded separately. No legal product classifications are invented: the domain accepts sourced decisions from a trusted compliance port. Tests use synthetic products and policies.

| Requirement | Starting classification | Reuse / final coverage |
|---|---|---|
| Pharmacy | PARTIAL | Existing PHARMACY provider classification; extension contract and identity constructor added. Provisioning/storage binding missing. |
| Member / pharmacist | PARTIAL | Account/profile and pharmacy_staff foundations; verified pharmacist contract added. Trusted pharmacist membership adapter missing. Existing pharmacy_staff has no dispensing permission. |
| Licence / documents | MISSING | Private document reference and validity contract added; licence verification and storage binding missing. |
| Customer / Person | REUSABLE | Existing Person ID and WACRM mapping imported; golden test resolves customer with existing IdentityRepository. Runtime policy binding missing. |
| Address | REUSABLE | Existing CRM/person profile infrastructure; Pharmacy address ownership/service mapping remains to be established. No duplicate table created. |
| Family / relationship | PARTIAL | Existing caregiver authorization is purpose-bound, not a complete family graph. Pharmacy relationship contract/adapter remains missing. |
| Request / items | MISSING | Added aggregate, validation, creation and transitions. Durable adapter missing. |
| Prescription / files | PARTIAL | Existing health document infrastructure; Pharmacy private-reference/person-binding contracts added. Actual storage authorization remains missing. |
| Pharmacist review | MISSING | Added review decisions/evidence and protected transition guards. Verified membership adapter missing. |
| Availability | MISSING | Added manual item quantity evidence before quote preparation. |
| Quote / items | MISSING | Added exact reviewed-item matching, integer paise totals, immutable versions, expiry checks and stale-approval rejection. |
| Order / items | MISSING | Added request conversion and immutable accepted quote snapshot; approved-only sequential fulfilment. |
| Pick / pack event | MISSING | Added transition audit records; separate durable canonical event binding missing. |
| Invoice | MISSING | Added manual private invoice reference after pharmacist final check. |
| Payment | MISSING | Added COD/pharmacy UPI mode and manual UPI reference. Payment settlement/refund accounting not implemented. |
| Delivery / events | MISSING | Added manual rider/reference and audited dispatch/delivery/completion. |
| Refill opportunity | PARTIAL | Existing follow-up foundation; Pharmacy refill contract/calculation/event binding remains missing. |
| Support case | PARTIAL | Reuse CRM conversation/support infrastructure; Pharmacy linkage remains missing. |
| Consent | CONFLICTING | Existing health-context purposes differ from privacy/prescription_processing. Added purpose-specific evidence and live policy port; authoritative persistence/revocation binding unresolved. No silent mapping of clinical consent to privacy consent. |
| QR | MISSING | Permanent QR identity represented; allocation/provisioning missing. QR rendering/scan funnel is Gate 5. |
| Compliance rule | MISSING | Added sourced effective/reviewed decisions and fail-closed completeness guard. Authoritative rule store/versioning missing. |
| Audit event | REUSABLE | Existing health events and audit infrastructure; new domain event contract added. Durable canonical audit binding missing. |
| Request state machine | MISSING | All supplied states represented; explicit normal/exception transition graph added. Terminal states cannot jump to fulfilment. |
| Order state machine | MISSING | All supplied states represented; guarded normal sequence and explicit failure/return edges. Hold recovery remains intentionally blocked pending governed recovery design. |
| Pharmacist-only actions | PARTIAL | Domain rejects staff clinical review/final verification. Runtime verification of pharmacist registration remains missing. |
| Customer approval | MISSING | Domain latest-version, unexpired approval required before conversion. |
| Fresh reorder review | MISSING | New DRAFT request resets Rx/consent/review/quote/approval; customer captures fresh evidence and pharmacist reviews again. |
| Prescription / prohibited products | PARTIAL | Rx required at approval; live compliance port checked before progression. Real rule policy missing. |
| Tenant isolation | REUSABLE | Existing account authorization; domain scope checks added. SQL/RLS proof absent for new aggregates. |
| Idempotency | REUSABLE | Existing operational commands show canonical pattern; new atomic receipt contract and actor/payload conflict checks. Concurrent test proof only. |
| Core request/quote/order/reorder events | MISSING | Added domain audit events for implemented flow. Durable event publishing absent. |
| Application/verification/live/QR/reorder-completed events | MISSING | Event producers not yet implemented; no fabricated event evidence. |
| Customer creation | EXISTING | Reuse existing IdentityRepository, not a second customer service/database. |
| No UI for G1 | NOT REQUIRED FOR V1 G1 | No UI/routes added; actual Pharmacy surfaces belong to Gate 2. |
| Inventory/POS/ERP, autonomous AI, gateway/wallet, Shadowfax | NOT REQUIRED FOR V1 | Excluded per instruction. |

A complete domain-service closure must cover the remaining contracts and bind the ports to the existing canonical systems, then prove durable provisioning, workflow, audit, and regression behavior on an approved isolated target. The current domain test seeds a Pharmacy and trusted actor/policy fixtures; it does not prove real pharmacy creation, verification, or persistence.
