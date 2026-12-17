# WPN existing asset utilisation and gap bridging audit — V1.0
Date: 13 December 2026 IST. Scope: connected GitHub inventory and canonical repository source review; not fresh runtime certification.

## Historical work already captured
- docs/integration/maximum-historical-reuse-014.md and -dispositions.md record 47/47 historical dispositions on 1 November 2026, 52 focused tests passed, TypeScript/build/lint passed at that historical point. Those are recorded historical results, not tests rerun for WPN.
- docs/consolidation/forensic/INVENTORY_SUMMARY.md reports 14 repositories, 280 worktrees, 711 local branches, 4008 remote-tracking branches, 754 hashed files and 20 archives. Original local files were not reopened in this session.
- docs/consolidation/CANONICAL_PLATFORM_REGISTER.md requires canonical-first, smallest safe delta, evidence-based release.
- Eight repositories visible to the WhatsMedi GitHub account. Four WhatsMediGPT*7pixs repositories return 404 "This repository is empty"; original developer sources/backups not accessible via these repos. WhatsMedi/whatsmedi is governance README; whatsmedi-platform is scaffold; independent-platform is implementation candidate; WhatsMediHQ/wacrm remains separate transport/CRM, not a runtime dependency of WPN.

## Reuse/gap dispositions
| Asset | Existing evidence | Decision / remaining gap |
| --- | --- | --- |
| Universal identity & provider registry | operations/account-authorization.ts; operations/provider-signup.ts; operations/provider-activation.ts; canonical migrations | Reuse existing authority; verify hosted parity and premises cardinality. |
| Pharmacy identity | pharmacy/identity.ts, persistent-service.ts | Reuse existing ID/Partner ID/QR ID/slug allocation after provenance check. Draft UUID is not new pharmacy identity. |
| Provider credentials | operations/provider-credential-storage.ts, provider credential review UI, activation RPC | Reuse private documents and independent review; add confirmed FSDA-specific field projection only. |
| Owner workspace | components/pharmacy/digital-growth-partner.tsx, provider-experience/service.ts | Extend existing private workspace. |
| Digital growth | pharmacy/digital-growth-service.ts, api/pharmacy/digital-growth/route.ts | Reuse adapter; save currently returns 503 pending persistence. |
| Website and routing | website/pharmacy-provider-page.tsx, pharmacy/page-registry.ts, host-routing.ts | Adapt existing public information architecture; dedicated approved disclosure publication remains a gap. |
| QR | pharmacy/identity.ts, digital-growth-partner.tsx | QR identity and secure private link exist; public disclosure QR and print poster not verified. |
| HealthMap | api/provider/health-map/route.ts, health-os/health-map.ts | Private account-scoped aggregate intelligence, not public pharmacy map. Extend only privacy-safe appropriate primitives. |
| Marketplace | pharmacy/discovery.ts, pharmacy/marketplace.ts, marketplace/service.ts, pharmacy-bridge | Preserve existing history. Do not activate transactions. Neutral discovery requires separate projection and legal review. |
| WhatsApp / WACRM | messaging/onboarding-state.ts, signed-onboarding.ts, whatsapp-handoff.ts, adapter/transport files; separate WACRM repo | Reuse governed communication boundary only; verify transport, consent and policy before sending. |
| Value Ledger | provider-experience/service.ts | Reuse existing service for technology metrics only. |
| MediMitra | app/medimitra/page.tsx | Reuse brand/login; partner earnings/workspaces explicitly planned. Attribution and permissions require implementation. |
| Seeker/AI | identity, health-os, medcaregpt, agent-runtime, carenetwork directories | Protect existing seeker programme; reuse governed handoff only; no clinical or prescription scope expansion. |
| FSDA-specific disclosure, stock importer, price ledger | recursive canonical base tree filename scan did not identify dedicated named modules | Confirm content/legacy gaps before new implementation; prototype parser is candidate, not accepted production code. |

## Immediate engineering priorities
1. Resolve canonical runtime/database parity and inactive synthetic DB; execute PR #13 tests and full suite; no live migrations.
2. Replace duplicate-identity assumptions in schema candidate with a verified reference to existing pharmacy/premises identity. No second registry.
3. Audit and deny WPN reachability to legacy order/prescription/quote/checkout/payment/delivery routes and actions. Preserve source; do not silently change unrelated services.
4. Extend owner workspace with private versioned disclosure draft and stock preview; adapt existing parser with genuine sample files.
5. Confirm original FSDA circulars, hosted URL acceptance, scope and fields; then implement reviewed public projection and counter QR. No compliance guarantees.
6. Implement reminders, partner attribution, and optional seeker handoff after core pilot.

No new application, database or identity stack. No production publication, deployment or activation. This audit does not establish a reuse percentage, cost saving, complete historical coverage or current test pass. Reopen office backups and legacy archives only to identify unique missing value; preserve provenance.
