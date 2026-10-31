# WhatsMedi ProviderVerse — final unified operating scope

Owner-supplied scope adopted 22 October 2026. This document describes the intended complete service model and distinguishes it from verified implementation. It does not supersede identity, consent, tenant isolation, clinical governance or the eight release gates.

## Promise and purpose

“Keep your identity and professional control. WhatsMedi connects your digital presence, patient communication, daily operations and continuity of care.”

Discover → Register → Verify → Set Up → Activate → Receive Requests → Deliver Services → Get Paid → Follow Up → Grow.

The detailed lifecycle separates service review, delivery and reconciliation into eleven stages. Payment timing varies by service; no universal prepayment or postpayment rule is imposed.

Daily loop: Open dashboard → review requests → confirm and assign → deliver care → document → reconcile → follow up.

The service journey starts with the seeker's need: Seeker asks → WhatsMedi understands → suitable provider is identified → provider reviews and confirms → service is delivered → outcome is verified → follow-up continues.

Every seeker request must have a responsible provider, a visible status, a defined next action and evidence of closure. A provider application, an acknowledgement and an accepted request are not evidence of completed service. WhatsMedi AI assists; authorised professionals retain clinical decisions and approvals.

## Eleven-stage acceptance and existing-system mapping

| Stage | Required result | Existing asset to reuse | Current verified limit |
| --- | --- | --- | --- |
| Discover | Category-relevant service explanation | Master Website /providers, category pages and resources | Website preview READY; protected HTTP verification blocked |
| Register | Authenticated person, account and organisation | Existing signup, provider provision and identity/consent | WhatsApp draft collects business intake only; no automatic account creation |
| Verify | Category-specific credential decision and approved scope | Provider Activation Engine, private credential bucket, independent reviewer | Existing four migration prerequisites now applied; live provider/reviewer acceptance remains required |
| Set up | Services, prices, locations, capacity, staff, permissions, payment arrangements | Provider OS/WACRM, provider registry and service configuration | Five WhatsApp business questions are preliminary setup, not complete configuration |
| Activate | Readiness decision, approved listing, branded WhatsMedi Space, QR/request links | Existing private presence, eligibility and publication controls | No category may be called active from a chat confirmation; branded public-space/QR completion needs live acceptance |
| Receive requests | Tenant-scoped traceable request, consent and responsible provider | CareDesk/WACRM, J0/J1 service requests and governed command bridge | Existing contracts/tests are not proof of live channel operation |
| Review and confirm | Suitability, scope, timing, capacity, price, preparation and accountable acceptance | Existing ACKNOWLEDGED/ACCEPTED/DECLINED request decisions and workflow policy | Capacity reservation, price confirmation and assignment must be proved by their actual backend |
| Assign and deliver | Category workflow performed with scope, staff and professional approvals | Category packs, authorised operations, existing J1/J2/J3 adapters | Packs are declarative; some coordinators are in-memory; no complete live fulfilment claim |
| Close and reconcile | Authorised documents, completion evidence, invoice/payment/refund reconciliation and issue resolution | Existing completion/outcome controls plus approved financial/document adapters | Neither chat selection nor local COMPLETED state proves delivery or payment settlement |
| Follow up | Fulfilment/outcome check, unresolved-need handling, consented next action and authorised record updates | Existing follow-up contracts, Health Context, Health Orbit/Next integration points | J3 follow-up preparation explicitly has writeHealthOS=false; production write/consent evidence still required |
| Grow | Measured service quality, retention and consented network collaboration | Existing value ledger, CareNetwork and CareCircle | No guaranteed leads or earnings; marketing consent separate from setup consent |

The lifecycle is an operating model, not a second database state machine. Reuse the canonical operational journey states and existing request contracts; add missing execution capabilities behind their existing authority and audit boundaries.

## Seeker-to-provider responsibility mapping

| Seeker stage | Provider responsibility | Closure/next-action evidence |
| --- | --- | --- |
| Express need | Clear service descriptions and enquiry channels | Request reference or a clear unsupported-service response |
| Understand and check | Minimum intake, eligibility and professional-review rules | Relevant consent, requirements and escalation decision |
| Find suitable service | Accurate credentials, service scope, coverage and availability | Eligible provider/service match; no invented availability |
| Submit request | Receive relevant consent and information in CareDesk | Traceable request with accountable owner |
| Review and clarify | Authorised assessment and secure document collection | Clarification recorded with responsible reviewer |
| Confirm service | Accept scope, reserve capacity and assign responsibility | Explicit timing, price, preparation and acceptance |
| Receive service | Execute the approved category workflow | Staff/task/approval and handover records |
| Receive completion evidence | Securely release authorised records | Prescription/report/summary/delivery/handover evidence as applicable |
| Reconcile | Resolve invoices, receipts and outstanding issues | Applicable payment/reconciliation evidence |
| Verify outcome | Address incomplete fulfilment or unresolved needs | Seeker confirmation or an accountable exception/escalation |
| Continue care | Consented aftercare and relevant records updated | Next action, owner and due time or documented no-follow-up decision |

Design backwards: desired outcome → service and limits → credentialed provider/staff → delivery tasks/approvals/handovers → capacity/time/price/preparation → minimum information/consent → WhatsApp/web/QR/Space entry. Then verify the forward loop using real evidence.

## Category-specific delivery acceptance

| Provider | Deliverable to define before onboarding | Accountable professional/role | Completion and continuity evidence |
| --- | --- | --- | --- |
| Doctor | Consultation and agreed care coordination | Registered doctor | Authorised consultation record, permitted prescription/referral where applicable, agreed follow-up |
| Clinic | Appointment, reception/queue and multi-professional service | Authorised clinic professional and coordinator | Attendance/service record, responsible clinician, aftercare and unresolved tasks |
| Hospital | Department, admission or discharge coordination | Hospital-authorised coordinator/professional | Facility confirmation, authorised handover, discharge/follow-up arrangements |
| Pharmacy | Secure prescription/list intake, review, quote and approved fulfilment | Registered pharmacist | Pharmacist review, dispensing record, delivery/collection evidence, reconciliation and pharmacist-reviewed refill next action |
| Diagnostic laboratory | Test booking, preparation and sample lifecycle | Qualified laboratory professional | Sample acceptance/exception, authorised report release and result-access follow-up |
| Imaging centre | Scan booking, preparation and reporting coordination | Qualified imaging professional | Modality/preparation checks, attendance/completion, authorised report access and follow-up |
| Dentist | Dental appointment, treatment stage and aftercare | Registered dentist | Stage completion, authorised care instructions and recall plan |
| Physiotherapist | Session or home rehabilitation service | Registered physiotherapist | Session evidence, clinician-defined progress review and next session decision |
| Homecare agency | Suitable worker, visit or shift service | Authorised coordinator and qualified worker | Assignment/competency, visit/shift evidence, family handover and exception resolution |
| Nursing provider | Within-scope nursing service | Registered nurse/authorised nursing professional | Scope/clinical-direction check, visit record and professional handover |
| Mental-health professional | Confidential consultation and supported continuity | Qualified professional | Enhanced access, confidential completion evidence and approved escalation/follow-up |
| Ambulance service | Authorised transport with suitable vehicle/crew | Authorised transport coordinator and crew | Explicit acceptance, pickup/trip/handover evidence and receiving-facility acknowledgement; no unverified emergency dispatch |

Pharmacy commerce remains in secure web/PWA workflows with pharmacist controls. WhatsApp supports permitted access, communication and notifications; the conversation template does not enable medicine checkout. The ambulance policy pack leaves emergency dispatch inactive. Other restricted actions remain subject to existing governance and enabled integrations.

## Current WhatsApp implementation

One template in the existing WACRM engine: whatsmedi_providerverse. Entry keywords: join provider, provider setup, provider support. It contains setup consent, two category menus, five tailored business questions for each category, review/edit/cancel, independent-review handoff and seven support topics. Buttons and list messages are not a published Meta native WhatsApp Flow form.

Source: commit 201937056519b0d0bd0ea4b155d7f7f42a495168, PR #9. CI passes: 1,577 tests (17 new conversation tests), lint, TypeScript, website checks and production build. Live draft fe2f83f3-be5a-44cb-b787-079aa793347b is in the configured existing WACRM account. Read-back: draft, zero executions, 112 nodes, 60 questions, 12 category review screens; bidirectional database comparison matches source exactly.

This is assisted intake and team routing. Verification status, appointments, availability changes, service requests, follow-up, pause/resume and privacy menu choices are handed to an accountable team, not automatically executed. A confirmed intake is not provider registration, approval or service activation.

## Completion blockers and release order

The mapped production Supabase project is tyaittqixrzufrqbppqb. Latest checkpoint: zero whatsapp_config rows; activation, credential, CareCircle and security migration prerequisites are now applied and access-checked. See LIVE-READINESS-2026-10-22.md for evidence. Existing production deployments were CLI uploads with no Git commit recorded, and source-file responses are truncated. Preserve and reconcile that source before promoting the GitHub build.

1. Reconcile the existing deployed/local source and retain recovery evidence.
2. Database prerequisites are applied. Complete real authenticated upload/review acceptance against the existing private storage and RPCs; do not reapply the migrations.
3. Restore or configure the existing approved Meta NKHC/WhatsMedi number through secure credential entry; verify signed inbound and authorised outbound without exposing tokens.
4. Reuse the staged draft after checking keywords, existing flows, consent, team routing and authorised account access. Do not create another ProviderVerse flow.
5. Connect registration/setup and authenticated credential submission to the existing backend; prove reviewer independence and activation status read-back.
6. Complete one real provider service loop: actual request → professional confirmation → delivery → authorised evidence → reconciliation → seeker outcome check → consented next action/records → economics review.
7. Remove founder intervention for that loop before expanding categories, consistent with the existing execution law.

Acceptance evidence must distinguish local unit tests, isolated database tests, a deployed preview, a staged live draft, live channel delivery and a real fulfilled service. None substitutes for the next.
