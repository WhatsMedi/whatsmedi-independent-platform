# Gate 2 — Batch 1 repository baseline and construction map

**GATE 2 NOT CLOSED — IN PROGRESS.** Gate 1 remains formally closed. This checkpoint covers the explicitly requested first batch: reconnaissance, baseline, root-cause repair, capability mapping and the next vertical construction boundary. No Gate 3 work, new domain schema, migration application or commit occurred in this batch.

Repository: `C:\Users\pc\WhatsMedi\wacrm`. Branch `medcaregpt-platform-20260922`, HEAD `84354f8af1c881dc0c7b1ec492088aa836b1834f`. The working tree already contained extensive user work; `baseline-git-status.txt` and `baseline-diff-stat.txt` capture it before source edits. Prior Gate 1 artifacts were not rewritten.

## Baseline results

| Check | Exact result | Evidence |
|---|---|---|
| `npm run typecheck` | PASS, exit 0 | `baseline-typecheck.log` |
| `npm test` | 147 files passed, 1 suite failed / 148; 1,256 tests passed, 4 skipped / 1,260; exit 1 | `baseline-tests.log` |
| Targeted baseline (command below) | 51 files passed, 1 suite failed / 52; 248 tests passed, 4 skipped / 252; exit 1 | `baseline-targeted-tests.log` |
| `npm run build` | PASS, exit 0 | `baseline-build.log` |

Targeted baseline command:

```text
npm test -- src/whatsmedi/crm src/whatsmedi/identity src/whatsmedi/health-context src/whatsmedi/medcaregpt src/whatsmedi/agent-runtime src/whatsmedi/build-control src/lib/whatsapp/send-message.test.ts src/lib/whatsapp/resolve-conversation.test.ts src/lib/api/v1/contacts.test.ts src/lib/auth/account.test.ts
```

There are no dedicated persisted-journey or provider-onboarding test suites in the inspected source. Their absence is NOT a passing test result. Provider directory and appointment-adapter contract tests are included in the MedCareGPT baseline; they do not prove provisioned clinics or real provider supply.

The sole baseline regression is `src/whatsmedi/crm/crm-runtime-write-e2e.test.ts` setup. Gate 1 production composition and live Supabase proofs pass in the baseline. Build warnings about deprecated middleware/Edge runtime and the parent lockfile are unchanged.

## Ownership root cause and repair

Classification: **A — stale fixture and E — incorrect query**, not a missing ownership migration or a reason to add `accounts.owner_id`.

- `supabase/migrations/017_account_sharing.sql` defines `accounts.owner_user_id`; membership is `profiles.account_id` with `account_role`.
- `src/types/index.ts` uses `owner_user_id`.
- Production `src/lib/api/v1/contacts.ts:resolveAuditUserId` resolves the WhatsApp configuration owner, with an account `owner_user_id` fallback.
- The read-only live OpenAPI probe confirms `accounts.owner_user_id` exists and `owner_id` does not. See `live-schema.json` and `schema-probe-final.log`.
- The test previously queried `accounts(id, owner_id)`, selected an arbitrary account, and omitted required contact `user_id`. After the first correction, the arbitrary account lacked WhatsApp configuration; that honest intermediate failure is retained in `baseline-blocker-repair.log`.
- The repaired fixture starts with an existing configured account, resolves its canonical owner, validates owner membership, supplies contact `user_id`, creates a clearly labelled synthetic contact/conversation, invokes the real production writer with Meta mocked, and reads the persisted message/conversation. It requires a service-role test client; it cannot silently fall back to an anonymous key.
- The fixture refuses legacy encrypted configuration that the production writer would opportunistically rewrite. No configuration is created or overwritten. Cleanup is restricted to created identifiers, checks errors, and account-scopes parent deletions.

`npm test -- src/whatsmedi/crm/crm-runtime-write-e2e.test.ts`: **4/4 passed** after root-cause correction (`baseline-blocker-repair-final.log`). This proves the writer slice, not consent, journey, tenancy or provider onboarding.

## Live database and migration state

`schema-probe.mjs` is read-only: it records table/column and RPC names, not patient rows or credentials. It found **57 exposed tables**. Existing domain tables include canonical Persons, WhatsApp identities, mappings, person memberships, authorizations, clinical context/events, AI audit, CRM actions, appointments, follow-ups, outcomes, and the Gate 1 execution ledger. No exposed provider, service, organisation, clinic, family, need or journey tables were found.

All three manually applied Gate 1 RPCs are present: `claim_whatsmedi_action`, `create_whatsmedi_action_appointment`, `finish_whatsmedi_action`. Their live operation is additionally covered by Gate 1 regression. The PostgREST interface cannot read the private `supabase_migrations` schema (`PGRST106`); this is **not evidence that migration history is absent**. Direct SQL/history inspection and comparison of function definitions remain prerequisites before applying any additive Gate 2 migration. No migration was rerun, repaired in history, or applied in this batch. Gate 1's manual migration must not be blindly replayed.

## Existing architecture and surfaces

Paths below are relative to the repository root stated above.

| Domain | Canonical structures / production paths | Integration finding |
|---|---|---|
| Entry / CRM contact | `src/app/api/whatsapp/webhook/route.ts`; `src/app/api/v1/contacts/route.ts`; `src/lib/api/v1/contacts.ts`; `src/lib/contacts/dedupe.ts` | Real entry and find-or-create exist; contact is not Person |
| Person / identity | `src/whatsmedi/identity/{types,service,repository,supabase-repository,wacrm-adapter}.ts`; migrations 043/044/046 | Account-scoped identity resolution, unique mappings and membership exist; reuse unchanged |
| Consent / permissions | migration 047; `src/whatsmedi/health-context/{types,service,authorization-policy,supabase-repository}.ts` | Purpose grants and enforcement exist; grant/revoke capture/evidence workflow missing for Gate 2 |
| Accounts / users | migration 017; `src/lib/auth/{account,api-context,roles}.ts`; `src/app/(auth)/signup/page.tsx` | Real session and API-key tenant boundaries; email signup is not provider/mobile verification |
| Contacts / notes / tags / fields | migration 001; `src/components/contacts/{contact-detail-view,contact-form,custom-fields-manager}.tsx`; `src/lib/contacts/tag-*.ts` | Existing WACRM data/UI; reuse, do not duplicate |
| Conversations / inbox | `src/lib/whatsapp/{resolve-conversation,send-message}.ts`; `src/app/api/whatsapp/send/route.ts`; `src/lib/api/v1/conversations.ts`; `src/components/inbox/` | Real communication/persistence; not linked to need/journey |
| Pipeline / work | migrations 001/002; `src/components/pipelines/`; migration 048; `src/app/api/v1/crm/actions/route.ts` | Pipeline/deal distinct from clinical progression; CRM action lacks full ownership/journey semantics |
| Transactions | migration `20260924231049_whatsmedi_gate2_transactions.sql`; `src/whatsmedi/crm/appointment-transaction.ts`; `src/app/api/v1/crm/{appointments,follow-ups,outcomes}/route.ts` | Existing durable rows, isolated operations; no event-governed lifecycle |
| Health timeline | migration 045 `whatsmedi_health_events`; Health Context repository | Existing canonical event/provenance store; transaction routes do not emit complete operational timeline |
| Audit | migration `20260921170237_whatsmedi_ai_tenant_data.sql`; `src/whatsmedi/ai-gateway/repository/usage-repository.ts` | Existing durable accountability sink; Gate 1 uses it; Gate 2 transactions not composed with it |
| Provider / service contract | `src/whatsmedi/medcaregpt/healthcare-adapters.ts`; `healthcare-action-handlers.ts` | Directory interfaces and in-memory reference implementation, not a persisted provider operational domain |
| Provider UI / Patient 360 | `src/app/provider/page.tsx`; `patients/page.tsx`; `patients/[personId]/page.tsx`; `services/page.tsx`; `appointments/page.tsx`; `follow-ups/page.tsx` | Authenticated account shell in people list; Patient 360 displays route ID and placeholder sections, not a reconstructed projection; appointments/follow-ups explicitly await backend connection |
| Gate reporting | `src/whatsmedi/build-control/`; `src/app/build-control/`; `src/app/api/build-gates/` | Gate 1 integrity check retained; Gate 2 now IN PROGRESS, never inferred closed from this report |

## 36-structure capability matrix

PROVEN below is scoped to the stated evidence. It does not mean all Gate 2 closure criteria for that area are satisfied.

| ID | Structure | Classification | Evidence / missing acceptance |
|---|---|---|---|
| 2.01 | Entry | EXISTS + PARTIAL | Webhook/public contact APIs operate; no operational need/journey entry |
| 2.02 | Person | EXISTS + PARTIAL | Canonical create/resolve/read proven; full Person update/search operational surface incomplete |
| 2.03 | Identity | EXISTS + PROVEN | Gate 1 identity and live CRM person identity tests; carry same Person through new journey |
| 2.04 | Consent | EXISTS + PARTIAL | Purpose-grant enforcement proven in Gate 1; capture/channel/scope/evidence/revocation operational API missing |
| 2.05 | Family / caregiver | MISSING | Actor type exists; explicit Person-to-Person relationship persistence absent |
| 2.06 | CRM | EXISTS + PARTIAL | Contacts, inbox, notes, tags, fields, pipelines exist; healthcare operational integration incomplete |
| 2.07 | Patient 360 | EXISTS + NOT INTEGRATED | UI shell; no fresh database projection of journey state |
| 2.08 | Conversation | EXISTS + PARTIAL | Real writer and read-back; need/journey/appointment linkage missing |
| 2.09 | Health Need / Service Request | MISSING | No corresponding persisted domain or application command |
| 2.10 | Journey Definition | MISSING | Flow automation exists separately; no patient workflow definition contract |
| 2.11 | Journey Instance | MISSING | No persisted patient journey instance |
| 2.12 | Journey Stage | MISSING | Pipeline stages are not patient journey stages |
| 2.13 | Journey Step | MISSING | No governed patient step progression |
| 2.14 | Task | EXISTS + PARTIAL | CRM action rows have status/due date; no canonical journey ownership/escalation lifecycle |
| 2.15 | Domain Event | EXISTS + NOT INTEGRATED | Health events and CRM tag events exist; no complete transaction/journey event production |
| 2.16 | Journey Transition | MISSING | No persisted state machine or transition-rule boundary |
| 2.17 | Provider | EXISTS + PARTIAL | ProviderRecord interface/directory contract; persisted professional/clinic relationships absent |
| 2.18 | Service | EXISTS + PARTIAL | Adapter contracts and navigation; no provider-owned configurable service persistence |
| 2.19 | Appointment | EXISTS + PARTIAL | Real table/create service/Gate 1 pending adapter; broader lifecycle and linkage incomplete |
| 2.20 | Confirmation / State | EXISTS + PARTIAL | SQL status constraint and truthful pending Gate 1 result; no attributable provider lifecycle transitions |
| 2.21 | Communication | EXISTS + PARTIAL | Real send/status/message persistence; journey trigger/purpose consent coupling missing |
| 2.22 | Reminder | EXISTS + NOT INTEGRATED | General flows/automations/templates; no journey reminder lifecycle evidence |
| 2.23 | Follow-up | EXISTS + PARTIAL | Table/create route/Gate 1 deterministic continuation; owner/response/outcome/journey completion absent |
| 2.24 | Outcome | EXISTS + PARTIAL | Outcome row + CRM action completion route; not atomic with journey transition |
| 2.25 | Timeline | EXISTS + NOT INTEGRATED | `whatsmedi_health_events` available; end-to-end operational reconstruction absent |
| 2.26 | Audit | EXISTS + NOT INTEGRATED | Existing durable sink; Gate 2 command attribution/permission decisions incomplete |
| 2.27 | Provider Signup | EXISTS + PARTIAL | User email signup; no provider/mobile verification/provisioning workflow |
| 2.28 | Organisation | MISSING | Account tenancy exists but is not a healthcare organisation domain |
| 2.29 | Clinic | MISSING | No clinic model or membership/provisioning boundary |
| 2.30 | Digital Clinic | MISSING | Provider navigation does not provision an operational container |
| 2.31 | WhatsMediCRM activation | EXISTS + PARTIAL | Account CRM works; no clinic-specific activation linkage |
| 2.32 | CareDesk activation | MISSING | Existing inbox/work surfaces can be reused; no activation/provisioning model |
| 2.33 | Trial entitlement | MISSING | No operational trial entitlement persistence/contract found |
| 2.34 | Full E2E | MISSING | Existing tests prove isolated CRUD or scan filenames; neither patient nor provider golden chain exists |
| 2.35 | Durable DB read-back | EXISTS + PARTIAL | Identity/messages/appointments/follow-ups/outcomes read back separately; no independent full Patient 360 reconstruction |
| 2.36 | Regression | BROKEN at baseline; writer blocker repaired | Baseline counts above; four writer tests pass after repair; final batch verification recorded separately |

Pipeline is a real, separate CRM domain with its own tests; synchronization with patient journey events is **NOT PROVEN**. Later-gate Health OS depth, autonomous workforce, real supply network, compliance certification, scale and pilot are OUT OF SCOPE.

## Important defects and safety findings

1. All four `src/app/api/v1/crm/` transaction endpoints accept client-supplied account IDs and use an admin client without `requireApiKey` / `requireRole`. Middleware does not authenticate these paths. This is a Gate 2 tenant-boundary defect, not permission to redesign Gate 1. Before extending these endpoints, reuse the established v1 authentication contract and validate linked resources within the authenticated account.
2. Gate 2 transaction migrations do not declare RLS or relational FKs for their account/contact/person links. Live policy/constraint metadata requires SQL inspection before schema repair; OpenAPI column discovery alone cannot prove RLS.
3. `crm-e2e.test.ts` and runtime inspection tests include source-presence checks. Passing those is discovery evidence, not E2E acceptance.
4. Some legacy CRM tests select existing contacts/conversations and restore modified previews, or can insert configuration if absent. They must be isolated to synthetic fixtures before being promoted into the authoritative golden-path suite. No real external WhatsApp call is authorized; the repaired test mocks Meta and refuses incidental token upgrades.
5. Provider UI labels and account signup cannot substitute for persisted provider verification, organisation/clinic separation or provisioning.

## Shortest production-path vertical spine

Reuse the existing contact/identity resolver and authenticated CRM command boundary. Extend the existing purpose-grant persistence with attributable capture metadata, without changing Gate 1 contracts. Add only the genuinely missing need and journey definition/instance/state structures, linking canonical account + Person + conversation. Reuse CRM actions for owned tasks, existing appointments/follow-ups/outcomes for operations, existing health events for timeline and existing audit sink for accountability. Keep pipeline/deal separate and synchronize through attributable events.

First executable slice: authenticated synthetic interaction → contact/Person resolution → recorded consent → persisted need → journey instance/initial task → persisted provider/service context → pending appointment → communication attempt state → follow-up → timeline/audit → independent read-back. Appointment confirmation must require a legitimate attributable boundary response; a local write is pending. Then deepen transitions, cancellation/reschedule, consent denial/revocation, tenant denial, replay, Patient 360 and family. Provider onboarding is a separate required vertical proof that must meet the patient spine through service/provider/clinic references.

Before applying schema: inspect private migration history and live policies/functions via the configured SQL administration boundary, reconcile the known manual Gate 1 application separately, then apply additive changes only. Do not rename or duplicate Person, appointment, audit or timeline systems.

## Checkpoint verdict

Post-repair verification:

- `npm run typecheck`: PASS, exit 0 (`typecheck.log`).
- `npm run build`: PASS, exit 0 (`build.log`).
- `npm test -- src/whatsmedi/medcaregpt src/whatsmedi/identity src/whatsmedi/health-context src/whatsmedi/agent-runtime src/whatsmedi/action-engine src/whatsmedi/crm/crm-person-identity-production-e2e.test.ts src/app/api/whatsapp/webhook/route.test.ts src/whatsmedi/crm/crm-runtime-write-e2e.test.ts src/whatsmedi/build-control`: **44 files / 250 tests passed**, zero failed/skipped, exit 0 (`targeted-tests.log`). This includes the repaired writer after cleanup assertions, Gate 1 live composition and identity read-back, policy/replay tests and Control Room integrity tests.
- The full-suite result remains the recorded pre-repair baseline; the final targeted pass is not described as a new full-suite pass. Legacy fixture-safety issues identified above need isolation before promoting them to the new golden suite.
- Browser read-back confirms Gate 1 CLOSED, Gate 2 IN PROGRESS, Gates 3–8 NOT STARTED with the approved names. Gate 2 capability proof is not inferred from the fixture repair.
- Git: unchanged branch/HEAD, 17 modified tracked files, 187 untracked entries, zero staged files; this includes pre-existing work. Exact listing: `final-git-status.txt`; summary: `git-summary.json`. No commit.

Batch changes: `src/whatsmedi/crm/crm-runtime-write-e2e.test.ts` (fixture and bounded cleanup); `src/whatsmedi/build-control/gates.ts`, `gates.test.ts`, `src/app/api/build-gates/evidence/route.ts`, `src/app/build-control/gate-overview.tsx`, `next.config.ts`, `GATES.md` (current gate state/names and fixed evidence links); this evidence directory. No healthcare production runtime or Gate 1 evidence was changed.

**Batch 1 establishes the real construction map and repairs the known regression fixture. GATE 2 NOT CLOSED.** The missing journey/provisioning models, tenant enforcement, operational consent capture, Patient 360 projection, negative-path suite and complete durable proofs are real implementation work. This report is not a closure manifest and cannot make the Control Room green.
