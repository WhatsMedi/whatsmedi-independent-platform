# WhatsMedi Pharmacy™ — Unified Website & Operating Journey Master Plan V3.0
**Date:** 12 December 2026 | **Status:** REVIEW PROPOSAL; NOT PRODUCTION RELEASE OR UP FSDA APPROVAL  
**GitHub destination:** WhatsMedi/whatsmedi, draft consolidation branch  
**Product:** Pharmacy-first vertical within one seeker-first WhatsMedi ecosystem.

## Executive decision

Build a single, multi-tenant **Pharmacy Website Engine™** connected to (A) WACRM/WhatsApp, (B) WhatsMedi OS/WhatsMedi One and (C) governed MedCareGPT assistance. Do not rebuild an online pharmacy as a fourth disconnected product. There are three user experiences: a **seeker-facing pharmacy network**, an **independently identifiable public website for each licensed pharmacy**, and an **authenticated provider operations workspace**; an administrator needs one separate verification/control interface.

**Non-negotiable:** independently licensed pharmacies own brand, customers, stock, invoicing, dispensing and physical fulfilment; WhatsMedi owns digital presence, discovery, verified routing and technology. No owned pharmacy, dark store or inventory. User's seeker MVP1 launch must not be delayed by unnecessary provider features.

## 1. Source reconciliation (what was actually reviewed)

**Google Drive source documents opened (selected authoritative sources, not every historic file):**
1. [WhatsMedi Pharmacy launch sitemap](https://docs.google.com/document/d/1tdsch6MHs_x1zmfZVZKY_h_xlwwKwOpcEgv2hDmmxt8/edit): consumer/provider journeys and domain routes.
2. [Existing six pharmacy pages](https://docs.google.com/document/d/1w2ke5ZGRNfuhLU1OlLkenx-7Rh0LK5cW9q2VtX2ffN8/edit): preservation of 6 existing paths.
3. [Final Master Blueprint](https://docs.google.com/document/d/1m1xoT2lHAY6FbSkMi1OnsYGFlCX8U62-4o3qkBquNJ8/edit): permanent partner identity, QR, consent, pharmacist and order state.
4. [Final 8-Gate Build Map](https://docs.google.com/document/d/19vBVIH06IAsxill9rdK2VsR0OMYiH34cjEiKD5sPYGg/edit): gate-specific definitions and closure tests.
5. [Provider Activation / Pharmacy Onboarding](https://docs.google.com/document/d/1F3uaXkw8weIxHEEgkMyAZk_DbKLvZpJaZW4D-qAP7vM/edit): few-step self-service, document check, Meta official authorisation and separate approval.
6. [Pharmacy Review Site E2E Audit](https://docs.google.com/document/d/15ZKsooEpWmtf5oPUViRqmBiAsoLBmshpGm-CPu-x1sI/edit): simulated vs live functions and nonnegotiable E2E evidence.
7. [Pharmacy Network Master SRS v1](https://docs.google.com/document/d/1eeozxdzsWozoYFWucbeXNhdvPP5atPD4/edit): P0 verified onboarding, P1 limited eligible enquiries, P2 regulated sales only after gates.
8. [One Pharmacy One Digital Business](https://docs.google.com/document/d/1y8RFtSlkFIPMJt_NBX9st4JSOWECxWcdBjTdLfG30ug/edit): local presence, merchant business toolkit and provider-owned WhatsApp.
9. [Pharmacy Network](https://docs.google.com/document/d/1qvOvNSvvOCub0zuSnNn1u5V3g3Pi_BkJLYpQfYWrFeQ/edit): parent/child QR, origin vs fulfiller distinction, repeat relationship.
10. [Technology Build Plan](https://docs.google.com/document/d/1GP9pPPb9NIJI2zzYPHQGuqf7v6nXfgNp0BvU-TSWKFA/edit): extend marketplace execution engine, no blind platform rebuild.
11. [Final For Pharmacies Page](https://docs.google.com/document/d/1WoNtiTiSRsD4LV6a5uiHYoOSgH76I6XJ-ai2LAN54hc/edit): owner-facing conversion proposition, ROI and value ledger.
12. [Final Integrated Business Model 2027–2030](https://docs.google.com/document/d/1N9q-QmCjlSlyea2Yr4GBqxtUeAMtTS80yfqgRzfafSw/edit): current free-first, inventory-free strategic baseline.

**GitHub code re-opened:**
- `WhatsMediHQ/wacrm@integration/final-canonical-v2-20261105` — `src/whatsmedi/pharmacy/directory.ts`, `host-routing.ts`, `digital-growth-service.ts`, `docs/gates/gate-8/GATE-8-PHARMACY-PILOT.md`.
- `WhatsMedi/whatsmedi-independent-platform@codex/independent-preview` — package stack Next.js / TypeScript / Supabase; source integration not yet verified.
- `WhatsMedi/whatsmedi@consolidation/master-source-registry-20261212` — `modules/01-pharmacy/GROWTH-OS-V2-HANDOFF.md`; prior HTML is a standalone frontend demo, NOT a deployed functioning backend.

**Strongest current-release caveat:** GitHub Pharmacy G8 document states `FIRST_REAL_PILOT_READY=NO` and `PHARMACY_SPECIFIC_FIRST_ORDER_LOOP=BLOCKED`. The growth service explicitly denies any public-listing/regulated-service gate changes. A pure directory/time helper is not evidence of a live verified directory.

## 2. UP FSDA official communications — public website requirements

Government UPFSDA public 22 Nov 2026 message and the 24 Nov 2026 UP Information Department press-note listing refer to the **1 October 2026 order** and hospital pharmacy enforcement **23 Nov–4 Dec 2026**. News reports describe:
- Pharmacy name, drug licence number, licence holder, licensed premises address.
- Appointed registered pharmacist name, registration number and photograph.
- Weekly medicine stock disclosure and regular updates.
- Public website address prominently displayed at pharmacy counter and usable URL/QR access.
- Applicable manufacturer/importer price-list visibility; special institutional/hospital pharmacy disclosures include manufacturer, brand/generic medicine identities and **PTR vs PTC**, where required.

**Unresolved legal questions:** the signed original 1 Oct order PDF and certified circular number have not been independently recovered/verified here. Whether a shared hosted `pharmacy.whatsmedi.com/p/{slug}` path or per-pharmacy subdomain is accepted as the pharmacy's own public website must be **confirmed in writing by UP FSDA**. Hospital pricing/coverage needs pharmacist+legal source-specific interpretation. No site may claim **government approved**, **FSDA compliant**, **guaranteed licence protection**, or other unsupported certification.

### Enforcement-oriented public disclosure contract
Every public pharmacy page includes:
1. Exact licensed legal name and optionally approved brand name, full licensed premises and map/address.
2. All applicable licence numbers/forms/status and licence-holder entity; licence validity record managed privately and published as permitted.
3. Appointed pharmacist legal name, registered council/number, consented photo, current appointment and verification/review date.
4. Weekly stock disclosure dated by week, source/submitter, last published time; **not** represented as real-time live availability.
5. Applicable statutory public medicine/price lists; separately labelled hospital PTR/PTC module if verified in scope.
6. Permanent human-readable URL, permanent counter QR, printable sign, publication and changes history, support/complaint channel.
7. If mandatory disclosure is incomplete/overdue: mark `INCOMPLETE / STALE`, block “verified compliant” marketing, alert owner/reviewer and maintain a truthful public update timestamp. Suspension/invalid licence prevents marketplace/commerce eligibility; publication behaviour follows legal advice.
8. A *separate* regulator-oriented evidence export: publication revision hashes, who submitted/reviewed, weekly stock snapshots, QR proof, timestamps, exceptions and notices (private admin).

## 3. Domain architecture and canonical URL map

**Master website `whatsmedi.com`:**
- `/pharmacy` — cross-audience landing page, seeker versus owner CTAs.
- `/pharmacy-partners` or `/for-pharmacies` — owner value proposition, digital service, onboarding.
- Preserve all legacy visible paths via canonical pages or safe permanent redirects (never blind replace).
- Seeker health companion remains `ask.whatsmedi.com`; care navigation links to Pharmacy network where applicable.

**Seeker + pharmacy public website engine `pharmacy.whatsmedi.com`:**
- `/` — searchable verified pharmacy directory and areas served (do not invent live inventory or opening status).
- `/p/{pharmacy_slug}` — **one distinct public pharmacy page for one licensed premises**; domain/subdomain regulatory acceptance pending.
- `/q/{qr_id}` — revocable, tagged dynamic QR redirect with correct pharmacy identity and permitted intent.
- `/how-it-works`, `/safety`, `/support`.
- `/request` — access point to separate authenticated secure PWA (activated only after legal/Meta/technical gates).
- `/track/{request_id}`, `/my-pharmacy` — private/authenticated where information is sensitive.

**Provider workspace `partner.whatsmedi.com`:**
- `/onboarding` → phone/ownership/licence/pharmacist/service area/document verification; preserve old alias `/partner/onboarding`.
- `/pharmacy` → WhatsMedi One dashboard using current host-routing contract.
- `/pharmacy/public-website` → regulated disclosure editor, publish previews and audit revisions.
- `/pharmacy/stock` → dated weekly stock disclosure, CSV/POS optional import and approval.
- `/pharmacy/qr` → parent/child QR and counter poster.
- `/pharmacy/inbox`, `/pharmacy/quotes`, `/pharmacy/delivery`, `/pharmacy/ledger` — gated by real transaction capability.
- `/pharmacy/team`, `/pharmacy/settings` — owner/pharmacist/counter/account permissions.

**Admin `admin.whatsmedi.com`:**
- `/pharmacies/review` — KYC and registered pharmacist human review.
- `/pharmacies/disclosures` — publish/stale/missing evidence report.
- `/pharmacies/qr` — printed QR evidence, revocation/replacement.
- `/pharmacies/gates` — G1–G8 release and safety evidence.
- `/pharmacies/operations` — only after live workflow certified.

### Preserve six existing canonical routes
| Existing route | Preserved purpose | Proposed new shared implementation |
| --- | --- | --- |
| `/pharmacy-marketplace` | Find independent pharmacies | `pharmacy.whatsmedi.com/` directory |
| `/partner/digital-pharmacy` | Partner digital storefront | authenticated editor; not mistaken for public website |
| `/pharmacy/upload` | Secure prescription/list intake | protected PWA; disabled before safety gates |
| `/pharmacy-ai` | Guided Pharmacy AI | governed assistance; no dispensing authority |
| `/refill-for-pharmacies` | Consent-based repeat and refill | provider workspace; feature-gated |
| `/partner/onboarding` | Pharmacy join and verification | new onboarding wizard, alias preserved |

The old sitemap and six-page listing are not identical; implement one route registry with aliases, metadata and verified redirects after checking live URLs/SEO.

## 4. Four website experiences

### A. Seeker homepage
Above fold: “Find a trusted neighbourhood pharmacy” + location/PIN input + public disclaimer (availability confirmed by pharmacy) + Ask WhatsMedi link. Two clear actions: **Find a Pharmacy**, **Own a Pharmacy? Join Network**. Results display pharmacy name, locality, licence verification evidence and timestamp, phone/hours only when confirmed, delivery/pickup status only when verified. Never fake provider ratings, stock, 15-min ETA or verified badges.

### B. Independent pharmacy website
Brand of partner first, “Powered by WhatsMedi™” as footer. Summary, legal licence and pharmacist public panels, stock update table with effective week, price disclosure section including hospital-specific rules if applicable, hours/location, QR scan/help, date of last revision, corrections/support. An authorised public disclosure editor is not the same as posting medicines to a WhatsApp catalogue. Permit site customisation without hiding statutory fields.

### C. Pharmacy owner acquisition page
Headline: “Your Pharmacy. Your Brand. Your Customers. WhatsMedi Adds the Digital Layer.” Benefits: website + QR, local discovery, incoming enquiries, own number/CRM, optional secure requests when approved, analytics/Value Ledger. Show clear boundaries (pharmacy invoices/dispenses, WhatsMedi software only). CTA **Create My Pharmacy Page** → secure wizard → submit for verification. Do not promise 1-day approval, FSDA sign-off, instant orders, guaranteed revenue or unapproved price plans.

### D. WhatsMedi One owner/staff dashboard
Private role-based tiles: Publication Health / Pending Documents / Weekly Stock Due / QR Assets / Contact Requests / Team / Support / Value Ledger. Display exact source and timestamp on metrics. Owner, pharmacist, counter staff, account staff and network verifier see only authorised actions. Existing POS remains operational.

## 5. Identity, data and lifecycle model

Minimum entities for first release:
- `pharmacy_tenant`, `licensed_premises`, `licence_records`, `pharmacist_assignments`, `provider_users_roles`.
- `onboarding_applications`, `verification_reviews`, `status_events`, `consents`.
- `public_profiles`, `publication_versions`, `weekly_stock_snapshots`, `stock_disclosure_items`, `price_disclosure_versions`, `hospital_price_rows`.
- `qr_ids`, `qr_placements`, `qr_resolutions` (privacy-minimised attribution), `public_page_events`, `audit_events`.
- Later release: `secure_requests`, `private_prescription_refs`, `pharmacist_reviews`, `quote_versions`, `orders`, `payment_receipts`, `delivery_receipts`, `reconciliation`.

**System of record:** Bucket B owns pharmacy/verification/publication/QR and pharmacy transaction truth; Bucket A (WACRM) owns messaging delivery and CRM interactions; Bucket C (MedCareGPT) may produce governed, non-authoritative suggestions. Independent pharmacy/POS owns actual stock, invoicing and dispensing. Signed events connect systems, not shared unrestricted databases.

Status separation (no single `active=true`):
`onboarding_status`, `licence_verification_status`, `pharmacist_verification_status`, `public_disclosure_status`, `marketplace_eligibility`, `regulated_service_eligibility`, `whatsapp_connection_status`, `subscription_entitlement`.

Publication state:
`DRAFT → SUBMITTED → REVIEWED → PUBLISHED → UPDATE_DUE/STALE → REVISED`; expiry, suspension and correction paths immutable/audited.

Pharmacy identity format: internal UUID + permanent `WM-PH-...` Partner ID + public slug + distinct premises + licence record + QR parent. Branch identity is not inferred from name or mobile number.

## 6. QR and WhatsApp routing

- Every premises gets a **parent/master QR** opening its legally verified pharmacy public page; child QRs tagged by counter, society, campaign and referral maintain the same pharmacy identity.
- WhatsApp `+91 7060 112 112` serves common entry, assistance and permitted status communications; pharmacist/medicine commerce proceeds in secure controlled PWA when lawful.
- A pharmacy may retain its own WhatsApp Business number/connection subject to official Meta authorisation. Do not silently transfer ownership or opt-in consent.
- QR resolver validates target status, returns the same premises public profile; revoked/stale QR redirects safely without inventing service.
- Consent / origin attribution distinguishes **source pharmacy** from **fulfilment pharmacy**, with explicit user selection and privacy limitation.
- WACRM transport connection presently unverified end-to-end; a former read had 401 invalid_api_key for flow/webhook introspection.

## 7. Release strategy: website-first without fake medicine commerce

**Release R0: Foundation / no user-facing claim**
Read-only source/provenance map; choose canonical Next.js app; route aliases; ensure Git/CI/Vercel parity and test tenancy.

**Release R1: UP FSDA-oriented pharmacy website pilot**
1 licensed premises → verified identity and appointed pharmacist → public page → dated stock/public price disclosure → dynamic QR → owner edit/submit, reviewer publish, weekly reminder, evidence export. This R1 does **not** require actual medicine-order transactions to provide useful public website infrastructure. However legal acceptance of shared-hosting remains blocked until clarified.

**Release R2: Five-premises network and seeker discovery**
Up to five real licensed partner sites, location/PIN, owner-verified hours, no fake stock/price/ETA. QR scan and useful enquiry metrics; error correction, stale publication reports, local search/Google Business owner-approved linking. Preserve seeker-first core app.

**Release R3: Gated pharmacy service journey**
Synthetic request/Rx → pharmacist access → stock attestation → versioned quote → customer acceptance → pharmacist invoice/dispense → documented fulfilment/last-mile POD and reconciliation. Then one genuine licensed pharmacy pilot only after applicable legal/clinical/security/Meta clearance.

**Release R4: Consent-based continuity and merchant growth**
Reorder as **new pharmacist-reviewed request**, consent-based reminders, permitted CRM, referrals, local SEO, Value Ledger with measured metrics; no automatic refills or unapproved drug promotions.

All R0–R4 show PASS/PARTIAL/BLOCKED separately. G8 remains BLOCKED pending genuine evidence.

## 8. Critical acceptance tests

R1:
- Unknown/incomplete licence cannot publish a verified banner.
- Expired/suspended licence cannot be marketplace-eligible.
- Pharmacist registration/photo missing or unverified cannot be silently passed.
- Weekly stock older than 7 days shows stale with dated last update, sends reminder; unchanged content is not treated as a new submitted stock declaration.
- Different pharmacy cannot edit another pharmacy's site/QR/stock.
- Public page does not expose owner bank details, staff PII beyond required licensed disclosures, patient data or prescription.
- PTR/PTC shown ONLY for correctly classified hospital/inpatient pharmacy under reviewed policy.
- Counter QR opens correct live licensed premises URL on Android/iPhone and passes screen/print QA.
- Update/review/approval actor, timestamp and source revision are independently traceable.
- Missing/failing QR resolver, disabled site, invalid slug, unpublished profile, broken links and mobile accessibility have fail-safe experiences.

R3:
- Cross-patient switch, no consent, wrong pharmacist role, unsafe product, missing Rx, stale quote, duplicate payment webhook, uncertain delivery and failed refund all fail safely; independent audit readback required.

Release approvals: technical owner, security owner, qualified pharmacy/regulatory reviewer, Founder on business claims and communications.

## 9. Conflicts in historical sources and explicit resolution

| Historical source proposition | Conflict | Decision |
| --- | --- | --- |
| “Hub 01 Zero to First Order”: separate F-92 pharmacy setup, racks, stock and Take.app | Violates later locked permanent asset-light position if WhatsMedi itself owns/operates pharmacy | Archive as historical experiment; may adapt only if an independently licensed third-party pharmacy operates every physical function |
| Master SRS: ₹499 activation / 10,000 pharmacies | Later 12 Dec free-first founding pilot and unvalidated economics | No hardcoded public activation price or 10,000 launch promise; commercial stage after evidence |
| Partner page: five pricing plans; earlier tier proposals conflict | No single signed tariff schedule | Pricing as gated editable proposal; display `Pilot / Contact us` initially |
| Master launch sitemap vs six canonical routes | Navigation paths differ | Canonical UX destination plus redirects, preserve path IDs and SEO |
| Some prototypes show medicine checkout, fast delivery or ratings | Actual Gate 8 blocked / no verified fulfilment | Label demo or hide until real proof |
| “All on WhatsApp” marketing shorthand | Sensitive regulated medicine checkout may violate Meta policy | WhatsApp-first communication, secure compliant web/PWA for transactions |
| QR “one generic entry” versus distinct shop QR | A generic QR loses premises identity and regulatory purpose | Unique parent QR per pharmacy, unlimited source-tagged child QR identities |

## 10. KPIs and release-control dashboard

**Publication:** verified public sites, fresh weekly stock%, missing disclosure%, QR-to-correct-site pass%, owner update time, reviewer cycle time.  
**Demand:** verified unique QR scans, seeker enquiries, qualified local matches, seeker-to-pharmacy interaction resolution.  
**Later fulfilment:** quote success%, approved requests%, genuine delivered%, disputed/failed%, median confirmation time, gross/contribution profit, merchant retention and consented repeat use.  
**Never count a demo order as a real completed order, a QR visit as a medicine sale, or a price-list entry as current stock.**

## 11. Immediate implementation backlog — smallest slice

1. **Source baseline:** freeze the three code repositories, current six routes and 36 Vercel projects; confirm canonical deployment and master-source SHA.
2. **Website domain route contract:** `pharmacy.whatsmedi.com/p/{slug}` with official hosting determination pending; QR points to current public licensed premises page, not generic chat.
3. **Schema and review queue:** tenant+premises+licence+pharmacist+publication-version+weekly stock+QR+audit.
4. **Public page:** visible required disclosures, dated weekly stock and applicable prices, location and clear partner ownership.
5. **Provider wizard:** save/resume, signed official identity proof, human verification and state-specific activation.
6. **Weekly job and export:** update reminders, stale state, reviewer action, downloadable inspection evidence.
7. **One real premises acceptance:** physical print QR, two mobile devices, regulator clarification and review of proof. No new medicine-order commerce until release R3 gates.

**Launch / regulatory status at authorship:** PLAN READY; source integration PARTIAL; live pharmacy storefront and legal shared-hosting acceptance BLOCKED; genuine pharmacy order and G8 BLOCKED.

---

**Evidence policy:** cited Drive documents are design/strategy artifacts, not proof of implementation; GitHub paths/SHAs establish actual source, not a live service; published UP FSDA messaging is authoritative for existence of direction but the signed original order and hosted-page interpretation remain unresolved. No real customer records, credentials, medicines or production assets touched in drafting this plan.
