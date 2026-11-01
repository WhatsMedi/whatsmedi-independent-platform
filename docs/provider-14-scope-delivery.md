# Provider-14 scope delivery ledger

This ledger records the canonical Next.js implementation after the read-only ProviderVerse recovery. It is evidence of source contracts and local verification, not a claim that external provider systems or live WhatsApp operations are active.

## Canonical source mapping

| Recovered material | Canonical destination | Disposition |
| --- | --- | --- |
| `provider-category-registry.js` frozen order and labels | `src/whatsmedi/provider-experience/provider-type-registry.ts`, `src/whatsmedi/website/public-catalog.ts` | Already represented; canonical TypeScript registry remains authoritative |
| ProviderVerse lifecycle (11 stages) | `src/whatsmedi/provider-experience/universal-provider-platform.ts` and `/providers/[category]` | Integrated as shared process/continuity contract |
| Category-specific scope and boundaries | `universal-provider-platform.ts` | Integrated as typed per-category scope data |
| Historical static HTML pages | `src/app/providers/[category]/page.tsx` | Not copied; existing Next template supplies canonical routes and branding |
| Historical WACRM wording/import assumptions | None | Excluded from runtime |

## Frozen category status

| # | Category | Public route | Local contract | Current state |
|---:|---|---|---|---|
| 1 | Hospitals | `/providers/hospitals` | Facility coordination | EARLY_ACCESS |
| 2 | Doctors | `/providers/doctors` | Consultation/referral | EARLY_ACCESS |
| 3 | Clinics | `/providers/clinics` | Team coordination | EARLY_ACCESS |
| 4 | Optical | `/providers/optical` | Optical enquiries | RESTRICTED_PREVIEW |
| 5 | Dental | `/providers/dental` | Dental coordination | EARLY_ACCESS |
| 6 | Diagnostics | `/providers/diagnostics` | Testing/collection | EARLY_ACCESS |
| 7 | PhlebGo™ | `/providers/phlebotomists` | Collection/custody | RESTRICTED_PREVIEW |
| 8 | Pharmacies | `/providers/pharmacies` | Pharmacist-controlled requests | EARLY_ACCESS |
| 9 | Homecare | `/providers/homecare` | Serviceability/assignment | EARLY_ACCESS |
| 10 | Ambulance Services | `/providers/ambulance-services` | Non-emergency transport information | EARLY_ACCESS |
| 11 | Rehabilitation | `/providers/rehabilitation` | Therapy continuity | EARLY_ACCESS |
| 12 | Wellness | `/providers/wellness` | Non-clinical wellbeing | EARLY_ACCESS |
| 13 | Allied Healthcare | `/providers/allied-healthcare` | Allied professional handoff | EARLY_ACCESS |
| 14 | Specialty Care | `/providers/specialty-care` | Specialist enquiry/referral | EARLY_ACCESS |

## Shared function contract

Every page now exposes: structure, function, process, expected outcome, evidence, next action, continuity, regulated scope, approved roles, available capabilities, planned capabilities, AI boundary, trust boundaries, audit events and integration limits. Server-side identity, tenant membership, consent, verification and state-transition checks remain authoritative; public category selection cannot grant access.

## Verification evidence

- Focused provider/scope/governance tests: **8/8 passed**.
- TypeScript: **PASS**.
- Scoped ESLint: **PASS**.
- Production build: previously passing on the same page template; rerun required if unrelated dirty files are changed.
- Hosted Supabase, live provider operations, external scheduling, payments, delivery and live WhatsApp: **NOT VERIFIED / BLOCKED by credentials and approval gates**.

## Security boundaries retained

- No WACRM runtime, API, database, auth or webhook dependency added.
- Unsupported categories remain restricted and have no workflow IDs.
- Trial and Founding 1,000 policy remains descriptive until server-authorized entitlement and billing contracts exist.
- No privileged migration or production data change performed.
