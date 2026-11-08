# WM-MCG-JOINT-LAUNCH-001 — Joint Launch Integration Contract

Status: implementation-ready draft; founder/vendor contract acceptance pending.

This document is grounded in the current WhatsMedi source at commit `d4e63b6`. It does not grant the MedCareGPT vendor access to WhatsMedi production secrets, authoritative healthcare tables, or unrestricted personal data.

## Current baseline

| Surface | Current implementation | Evidence | Status |
|---|---|---|---|
| Parent website | Next.js App Router, shared root layout and public navigation | `src/app/layout.tsx`, `src/whatsmedi/website/public-header.tsx` | Available |
| Canonical Auth | Supabase SSR/browser clients and callback route | `src/lib/supabase/server.ts`, `src/lib/supabase/client.ts`, `src/app/auth/callback/route.ts` | Available; hosted browser proof pending |
| Early Access | Server-only Supabase store, tenant-scoped idempotency, audit trigger | `src/app/api/v1/early-access/registrations/handler.ts`, `src/whatsmedi/early-access/supabase-store.ts`, migration `20261031180000_early_access_registrations.sql` | Blocked until Preview tenant/privacy config is supplied |
| Conversations | Existing authenticated workspace API and durable store contract | `src/app/api/private-workspace/route.ts`, `src/whatsmedi/workspace-preview/store.ts` | Synthetic preview only |
| Healthcare actions | Existing provider request and CRM/Health OS routes | `src/app/api/provider/requests/route.ts`, `src/app/api/v1/health-os/route.ts`, `src/app/api/v1/crm/*` | Server-authorized; E2E acceptance pending |
| WhatsApp | Existing signed webhook and replaceable WaPilot boundary | `src/app/api/whatsapp/webhook/route.ts`, `src/whatsmedi/messaging/wapilot-adapter.ts` | Live transport remains fail-closed |
| Stable Preview | Protected alias `whatsmedi-independent-platform-preview.vercel.app` | Vercel project `prj_Ckfc9dtFt2kTZdfaNIjCIJXcwxmb` | Existing alias targets prior READY build |

## Product ownership matrix

| Capability | WhatsMedi authority | MedCareGPT vendor scope | Shared boundary |
|---|---|---|---|
| Parent brand, domain and website | Owner | No ownership implied | Brand/metadata review before release |
| Healthcare identity and account mapping | Owner | Consumes opaque federated subject only | Versioned OIDC/OAuth handoff |
| Consent, purpose and revocation | Owner | Must enforce returned decision | Consent token/introspection contract |
| Provider verification and tenant membership | Owner | No self-declared privilege | Action request contains server-issued authorization context |
| Conversations and AI UX | Authoritative integration owner | Vendor may implement its website/workspace | Conversation IDs and ownership remain server-validated |
| Model/RAG/evaluation services | Receives approved results | Vendor implementation subject to contract | No direct writes to WhatsMedi clinical tables |
| Healthcare action requests | Owner | Requests only through integration API | Idempotency, audit and state-machine checks |
| Health OS/CareNetwork/CRM | Owner | No direct database access | Explicit action/status endpoints only |
| WhatsApp transport | Owner/governed adapter | Only if separately contracted and verified | Signed events, templates, consent and delivery receipts |
| Billing, subscriptions and entitlement | Owner for WhatsMedi products | Vendor for its own approved product terms | Separate ledgers and reconciliation IDs |
| Incident response and support | WhatsMedi for platform surfaces | Vendor for its service | Shared escalation and evidence retention |

## Versioned integration contract (v1)

All calls are HTTPS JSON, include `X-Integration-Version: 1`, correlation ID and idempotency key where state changes occur. OIDC authorization-code + PKCE is required for browser federation; raw cookies, passwords and service-role keys are never shared.

| Contract | Canonical path/action | Required server checks |
|---|---|---|
| Identity federation | OIDC authorization endpoint and callback owned by each site | issuer, audience, state, nonce, PKCE, subject mapping, session expiry |
| Account/tenant resolution | Internal server lookup; no client-supplied tenant authority | authenticated subject, active membership, account status |
| Consent grant/revocation | WhatsMedi consent service contract | purpose, scope, provenance, expiry, revocation timestamp |
| Conversation handoff | `/api/private-workspace` and `/api/v1/conversations` | owner subject, tenant, consent, rate limit, replay/idempotency |
| Provider discovery/request | `/api/provider/requests` and approved provider routes | seeker ownership, provider verification, tenant isolation, state transition |
| Action status/readback | Existing request/CRM/Health OS read APIs | actor authorization and purpose-specific projection |
| Audit/provenance | Existing audit/usage ledgers and correlation IDs | immutable actor, source, contract version and outcome |
| Usage/cost settlement | Existing AI usage repository; vendor usage export | no clinical text in analytics, signed usage records, reconciliation key |
| Error/retry | HTTP problem responses with correlation ID | bounded retries, idempotent replay, no duplicate action |
| Compatibility | `X-Integration-Version` plus documented deprecation window | reject unsupported versions safely |

### Forbidden payloads

Neither site may send `service_role`, Supabase secret keys, passwords, refresh tokens, raw patient records, prescription files, unrestricted provider credentials or unsigned action commands. MedCareGPT output is advisory and never authoritative clinical truth.

## Cross-domain authentication design

1. Each website keeps its own session cookie and deployment protection.
2. A user initiates federation from the destination site using OIDC authorization-code + PKCE.
3. WhatsMedi validates issuer, audience, state, nonce, code verifier, subject and account membership server-side.
4. The destination receives a short-lived, audience-bound session; no raw WhatsMedi cookie is copied across domains.
5. Every action request re-resolves actor, account, tenant, purpose and consent. A client-selected role, tenant or provider ID never grants access.
6. Logout, expiry and consent revocation invalidate the destination session or deny the next request.

## Consent and audit boundaries

- WhatsMedi owns consent records, purpose, scope, provenance, expiry and revocation.
- MedCareGPT may cache only the minimum approved context for the declared purpose.
- Clinical text is excluded from product analytics and commercial attribution.
- Every handoff carries `correlation_id`, `idempotency_key`, `contract_version`, actor subject and outcome status.
- A requested action is not a completed healthcare outcome until WhatsMedi records an authorized provider decision and verified readback.

## Vendor quotation reconciliation (D-01–D-24)

The referenced 7pixs quotation is not present in the canonical repository or supplied attachments available to this execution. Therefore no D-item is treated as accepted scope. The following register is the required reconciliation format and remains `NEEDS_CONTRACT_CLARIFICATION` until the signed quotation is provided.

| Item | Classification | Acceptance evidence required | Status |
|---|---|---|---|
| D-01 through D-24 | `NEEDS_CONTRACT_CLARIFICATION` | Exact quotation text, owner, environment, source handover, security evidence, test demonstration and support terms for each item | Blocked |

No vendor obligation, IP assignment, database ownership, support commitment, payment milestone or production credential access is inferred from the missing quotation.

## Commercial responsibility register

| Decision | Required owner | Current status |
|---|---|---|
| Who invoices each customer/product | Founder + vendor contract owners | Open |
| AI/API cost payer and usage reconciliation | Joint finance/engineering owners | Open |
| Refund, cancellation, tax and entitlement rules | Commercial/legal owner | Open |
| Support and incident escalation | Joint runbook owners | Open |
| Data-processing and subprocessors | Legal/security owners | Open |

Registrations, synthetic conversations and model responses are not revenue or clinical validation.

## Joint launch acceptance checklist

### Gate A — WhatsMedi

- [x] Approved parent brand and frozen navigation preserved.
- [x] Stable protected Preview alias exists.
- [ ] Early Access Preview tenant/privacy configuration supplied and persisted registration proven.
- [ ] Authenticated signup/login/password-reset browser evidence.
- [ ] Route, accessibility and responsive acceptance evidence.
- [ ] Founder acceptance.

### Gate B — MedCareGPT

- [ ] Vendor-owned `medcaregpt.health` staging/production evidence.
- [ ] Real model, durable history, RAG/source and safety evidence.
- [ ] Vendor handover, security and ownership acceptance.

### Gate C — Integration

- [ ] Signed v1 contract accepted by both teams.
- [ ] Synthetic identity federation and consent revocation tests.
- [ ] Governed action request/status/audit/restart E2E.
- [ ] No unauthorized data transfer.

### Gate D — Business operations

- [ ] Product availability, support, legal/privacy, monitoring and rollback approved.
- [ ] Founder acceptance.

## Critical dependencies and next mission

The single next WhatsMedi coding mission is **P0-WEB-LIVE-004 — Early Access Preview acceptance**:

1. Obtain the approved development tenant UUID and privacy-notice version.
2. Configure only those values plus the server-only Supabase key in protected Preview.
3. Submit one synthetic seeker and one provider registration.
4. Verify durable IDs, consent/audit rows, duplicate/idempotency handling and readback.
5. Run authenticated browser signup/login/reset and route acceptance.
6. Reassign the existing stable Preview alias only after the approved build is READY.

MedCareGPT vendor work and cross-domain federation remain parallel tracks, not reasons to weaken WhatsMedi authorization or enable live clinical/WhatsApp behavior.
