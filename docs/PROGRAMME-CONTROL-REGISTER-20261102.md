# WhatsMedi Universal Programme Control

Date: 2 November 2026 (Asia/Calcutta)

## Baseline

- Canonical branch: `codex/independent-preview`
- Local HEAD: `f7093d254211ef4b448e2ad25d9c311427f6ee57`
- Remote HEAD: `f7093d254211ef4b448e2ad25d9c311427f6ee57`
- Protected Preview: `dpl_BghexFbpYApvRc9x75BMcTMNuhXd`, READY at `https://whatsmedi-independent-platform-9y1iq8km4-drsmhealth-2137.vercel.app`
- Dirty boundary preserved: `WhatsMedi/`, `docs/model-research/`, `src/whatsmedi/model-research/`
- No production, DNS, live WhatsApp, live model or hosted Builder write was performed during reconciliation.

## Single queue

| Mission | Product/workstream | Source evidence | Status | Dependency | Acceptance proof | Priority | Owner | Next executable action |
|---|---|---|---|---|---|---|---|---|
| P0-WEB-LIVE-001 | WhatsMedi Web LIVE | `docs/evidence/WM-ALL-PAGES-9X42-2026-11-01.md`; Early Access route/API; protected Preview | PARTIAL | Approved synthetic browser session and durable Preview registration configuration | Route-by-route browser acceptance, registration ID/readback, duplicate/negative tests, responsive/accessibility evidence | ACTIVE | Canonical engineering | Run authenticated Preview acceptance for `/`, `/signup`, `/login`, `/forgot-password`, `/providers`, `/solutions`; verify Early Access persistence before any public beta decision |
| P1-CARE-SPINE-001 | Healthcare transaction spine / Gate 5 | `docs/gates/gate5-cross-tenant-relationship-review.md`; Gate 5 migrations and local tests | PARTIAL / HOSTED BLOCKED | Approved hosted Auth fixtures, provider membership and hosted RPC/schema readback | Real persisted seeker request, provider decision, audit, follow-up, restart and cross-tenant denial | NEXT AFTER P0 | Canonical engineering | Do not rerun migration; resume only after P0 and approved synthetic identities are available |
| P2-WA-001 | Official WhatsApp activation | `src/whatsmedi/messaging/wapilot-adapter.ts`; onboarding state contracts | BLOCKED | Verified sender ownership, signed webhook, vendor credentials, approved recipient and template evidence | Real inbound event, consented outbound delivery receipt and replay-safe callback | PENDING | Owner/vendor | Keep adapter fail-closed; collect owner-side transport evidence only |
| P3-MCGPT-LIVE-001 | MedCareGPT live intelligence | `src/whatsmedi/workspace-preview/governed-service.ts`; `/api/private-workspace` | HOLD / BLOCKED | Approved governed evaluator/model gateway and authenticated consented Preview | Non-synthetic model response with durable conversation, usage, audit and restart readback | PENDING | Canonical engineering | Keep feature flags off; no model activation until P0 Web LIVE is accepted |
| P4-PROVIDER-OS-001 | Provider OS, CareNetwork and Pharmacy | `docs/gates/gate-8/GATE-8-READINESS-MATRIX.md`; `docs/gates/gate-8/GATE-8-PHARMACY-PILOT.md` | PARTIAL / PHARMACY BLOCKED | Verified provider credentials, regulated workflow approval and hosted transaction proof | Category-authorized workspace, provider decision, pharmacy protected-document/order evidence | P2 | Canonical engineering | Preserve fail-closed pharmacy and provider verification; use existing Gate 5 contracts |
| P5-CLINICAL-COPILOT-001 | Clinical Copilot | `src/whatsmedi/health-ai/`; Gate 4/8 evidence | PARTIAL | Approved clinician identity, consent, governed model and human review | Authenticated bounded assistance with audit and no autonomous clinical action | P3 | Canonical engineering | No new implementation until P0/P3 prerequisites are accepted |
| P6-DEV-BUILDER-001 | Healthcare AI Developer Platform | `src/app/api/ai-platform/clinic-assistants/route.ts`; `supabase/migrations/20261102120000_whatsmedi_ai_clinic_builder.sql` | PARTIAL / HOSTED BLOCKED | Explicit approved synthetic developer account, Preview service credential and allowlist | Project/version 1+2 IDs, protected preview, ownership/RLS, audit/provenance and fresh readback | P4 | Canonical engineering | Keep to one synthetic template; do not enable until P0 and owner-side configuration exist |
| P7-LLM-RESEARCH-001 | Proprietary MedCareGPT research | `docs/model-research/research-baseline.md`; `src/whatsmedi/model-research/` | PARTIAL / OFFLINE ONLY | Rights review, immutable model revisions, held-out fixtures, clinical review and GPU approval | Reproducible manifests and evaluation evidence; no weights/training without approval | P5 | Research owner | Maintain synthetic manifests and dry-run validators; no GPU, downloads or deployment |
| P8-SCALE-COMMERCIAL-001 | Global scale and commercial expansion | Gate 7/8 readiness and release evidence | NOT STARTED | Accepted Web LIVE, transaction, WhatsApp, AI and provider foundations | Approved commercial, operational, privacy and scale evidence | P6 | Founder / programme owner | Defer until P0–P4 are accepted |

## Completed work not to repeat

- Homepage and MedCareGPT inline More behavior is committed and deployed; do not redesign it.
- MedCareGPT composer-before-actions hierarchy is committed in `14d60c1` and included in `f7093d2`.
- Synthetic Clinic Assistant Builder code, contract tests, migration source and protected route are committed in `f7093d2`; hosted acceptance is configuration-blocked, not missing architecture.
- Zero-WACRM runtime isolation and historical-source preservation remain standing constraints.
- Gate 5 local relationship/RLS contracts and prior migration reviews remain evidence; do not reapply completed migrations.

## Critical path decision

**Active mission: P0-WEB-LIVE-001.**

GO/NO-GO: **NO-GO for public Web LIVE** until authenticated browser acceptance proves persistent Early Access registration, signup/login/password recovery behavior, CTA routes, security boundaries, responsive accessibility and duplicate/negative handling on the protected Preview. A READY deployment is not acceptance.

P1–P8 remain queued or blocked by explicit dependencies above. No live MedCareGPT, WhatsApp, regulated pharmacy, clinical action, arbitrary Builder execution or GPU activity is authorized by this register.
