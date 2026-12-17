# WhatsMedi Pharmacy OS — Priority 01

**Status:** DESIGN + SOURCE-CANDIDATE IDENTIFICATION; **not a functioning imported application**.

## Business model

- **Asset-light:** independent licensed pharmacies own brand, licence, pharmacist, inventory, invoice, dispensing, fulfilment and patient/customer relationships.
- WhatsMedi provides hosted public storefronts, discovery, QR, CRM connectivity, matching, safe orchestrated requests and outcomes dashboard.
- WhatsApp-first, not WhatsApp-only. No blanket claim of approved online pharmaceutical commerce or arbitrary prescription checkout in chat.
- Provider receives one `WhatsMedi One™` role-specific workspace, not a separate app replacing existing pharmacy management systems.

## First customer and provider journey

1. Licensed pharmacy starts onboarding and submits verified owner/pharmacist/licence information via secure flow.
2. Human reviewer checks credentials, renewal/validity and attribution; access denied until verified.
3. Publish independently identifiable, timestamped public pharmacy website/URL and stable QR.
4. Publish licence holder, registered pharmacist name/registration/photo, address, contact, weekly stock and applicable price disclosures; record `last_verified`, `effective_week` and revisions.
5. QR or Ask WhatsMedi discovers verified eligible provider.
6. Secure authenticated web/PWA holds medicine requests and prescriptions with patient consent.
7. Qualified pharmacist reviews appropriateness, medicine scope and actual stock.
8. Pharmacy issues versioned quotation; patient accepts; pharmacy collects money and invoices according to applicable law.
9. Pharmacy prepares order and third-party delivery performs documented handoff; WhatsMedi coordinates.
10. Verified proof, dispute/exception resolution and consented follow-up update Value Ledger with factual outcomes.

## UP FSDA boundary

Official November 2026 government communication refers to 1 October 2026 website instructions for pharmacies: licence, pharmacist, weekly stock, price information and counter URL/QR. The signed underlying order and approval of multi-tenant shared-hosted/subdomain implementations remain **not independently verified in this registry**. Do not market hosted pages as government-approved compliance without written clarification. Hospital-pharmacy-specific PTR/PTC rules require separate legal interpretation.

## First delivery, not a 100-feature rewrite

**M1:** 1 approved public pharmacy page with real independent pharmacy, properly scoped disclosures, independent URL and QR. **M2:** 1 WhatsApp onboarding to human verification and approved page. **M3:** 1 synthetic secure pharmacy request to reconciliation with proven tenant/actor and reviewer rejection controls. **M4:** 1 lawfully executed real order and delivery verified by an independent qualified pharmacy and an external checker. **M5:** 3–5 pharmacy pilot with live operational and economic metrics.

### Candidate source evidence

- `WhatsMediHQ/wacrm`: branch `integration/final-canonical-v2-20261105`, `src/components/pharmacy/`, `src/whatsmedi/pharmacy/`, provider credential review.
- `WhatsMedi/whatsmedi-independent-platform`: canonical platform candidate; inspect before import.
- Vercel `whatsmedi-home-public-review`: pharmacy pages are **product UX reference only** until secure production contracts proven.

**No source code migrated yet. No government certification claimed.**
