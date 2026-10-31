# WHATSMEDI ONE + VALUE LEDGER — GATE 2 IMPLEMENTATION REPORT

BRANCH: medcaregpt-platform-20260922
HEAD: 84354f8af1c881dc0c7b1ec492088aa836b1834f
TIMESTAMP: 2026-09-26T15:35:52+05:30 (Asia/Calcutta)
VERDICT: 🟡 IMPLEMENTED BUT GATE 2 EVIDENCE INCOMPLETE
Gate 2 remains IN PROGRESS. Gate 1 remains CLOSED and immutable. No commit.

## 1. Repository discovery and reuse

Reused canonical implementations:

- Identity: src/whatsmedi/identity and resolve_whatsmedi_identity; no replacement identity model.
- Account ownership/membership: accounts.owner_user_id and profiles.account_id/account_role; src/lib/auth/account.ts and roles.ts.
- API keys: src/lib/auth/api-context.ts and src/lib/api-keys; new CRM scopes retain current-member attribution.
- Consent: whatsmedi_person_authorizations; purpose grants remain authoritative.
- CRM: existing contacts, conversations, messages, CRM actions, appointments, follow-ups and outcomes.
- Messaging: src/lib/whatsapp/send-message.ts; external Meta sends mocked in tests.
- Timeline/audit: whatsmedi_health_events and whatsmedi_ai_audit.
- Presentation: existing /provider routes and src/components/dashboard/metric-card.tsx.

Extended existing provider pages, four CRM mutation routes, API scopes, login return destination, Control Room evidence allowlist and GATES.md. Added src/whatsmedi/operations and src/whatsmedi/provider-experience. Exact source files are listed in BATCH-2-FILE-MANIFEST.md; unrelated pre-existing working-tree changes are preserved.

No second CRM, independent provider applications, duplicate consent architecture, replacement Gate 1 runtime, billing engine, AI briefing engine or healthcare fulfilment adapter was created.

## 2. WhatsMedi One

ProviderExperienceContext: IMPLEMENTED / INTEGRATED / LOCALLY TESTED. Resolves provider association, organisation, existing membership, independent provider type, operational role, permissions, trial and activation.

Dynamic Dashboard Composer: IMPLEMENTED / LOCALLY TESTED. One composition layer serves DOCTOR, CLINIC, HOSPITAL, DIAGNOSTIC_LAB, PHARMACY, HOMECARE and WELLNESS. Unsupported engines are unavailable extension points. Role/type/entitlement/activation filtering is tested. Capability announcements are filtered by eligibility. MedCareGPT Briefing remains unavailable.

The existing /provider workspace now hosts this experience. Patient pages show persisted operational journeys, explicit consent capture, controlled transitions, tasks, communications, follow-up, outcome and timeline. This is not a longitudinal health-context implementation.

## 3. Provider access

Public: existing signup/navigation retained; provider workspace redirects unauthenticated callers to login. Browser redirect verified.

Recognised provider: aggregate-only server abstraction LOCALLY TESTED. Phone lookup is not a public authorization mechanism. Signed WhatsApp handler integration of this abstraction is NOT PROVEN in this batch.

Authenticated workspace: server account-role and permission checks implemented. front_desk and accounts cannot read/write clinical capabilities; lab_technician cannot read financial metrics. Missing membership fails with committed denial audit. UI hiding is not the enforcement boundary.

Secure handoff: LOCALLY TESTED. Random token, hash-only persistence, five-minute expiry, actor/account/destination binding, single use, authenticated consumption and audit. Login return destinations are allowlisted. Not Gate 6 security certification.

## 4. Digital Clinic and operational spines

Provider spine: existing authenticated signup/account -> confirmed-mobile check against auth.users -> canonical person/contact -> provider -> organisation -> clinic/provider membership -> CRM/CareDesk activation -> 15-day trial -> configured service. Atomic SQL transaction, identical replay, conflicting replay and rollback tested. Re-provisioning cannot reset a revoked trial. Professional verification remains not_verified.

Mobile OTP UI uses existing Supabase Auth. Actual SMS configuration/delivery is NOT VERIFIED. Local fixtures model confirmed Auth identity; they do not prove external verification delivery.

Patient spine: entry -> canonical identity/CRM/conversation -> explicit purpose consent -> journey -> intake/owner/task -> need -> service selection -> pending appointment -> attributable staff-recorded success OR failure -> follow-up -> outcome -> closed operational journey -> timeline/audit. Invalid transitions reject. Consent revocation blocks booking and patient projection. Existing transaction tables are reused.

Communication: queued -> claimed -> canonical writer -> sent/uncertain. An uncertain or previously claimed send is not automatically retried. No delivered/read, external provider confirmation or automated follow-up claim is inferred. Local SQL tests use a synthetic canonical message row; existing live writer tests mock Meta. Full live spine integration is blocked before fixture creation.

## 5. Value Ledger

Value Event: implemented as evidence-linked attribution from committed canonical health events, unique per operational event.

Attribution: manual appointment/follow-up work is recorded_activity, never platform-generated acquisition or automation. A canonical outbound sent message yields communication.sent / patientsMessaged, not patient engagement or delivery. Unsupported revenue/time-saving/referral/AI attribution is rejected or explicitly unavailable.

Aggregation: authorised UTC today / 7 days / 30 days / trial / bounded custom periods. Duplicate commands do not duplicate value events. Trial read-back after database reopen shows one patient messaged, one appointment recorded/completed and one follow-up recorded/completed for the captured synthetic success journey. Revenue influenced, appointments generated, engagement and automated follow-ups are not reported as achieved value.

Financial permission enforcement: locally tested; financial requests require finance:read even when no attributable financial evidence exists.

## 6. Exact verification

| Check | Result |
|---|---|
| Typecheck | PASS, exit 0 |
| Focused Gate 2 + Control Room | PASS: 4 files, 51 tests |
| Gate 1 regression (original targeted paths, from full run) | PASS: 42 files, 232 tests, 0 failures |
| Gate 2/CRM/Control Room subset | 14 passed files / 17; 72 passed tests, 3 failed |
| Full suite | 149 passed files, 3 failed files / 152; 1,295 passed tests, 3 failed / 1,298; no skipped tests |
| Production build | PASS, exit 0 |
| Gate 1 closure evidence | All eight SHA-256 values unchanged |
| Live Supabase spine | FAIL/BLOCKED at preflight: PGRST202, required Gate 2 RPC absent; no fixtures created |
| Local durable read-back | PASS: on-disk PostgreSQL/PGlite closed and reopened, fresh projection and ledger |

Every remaining full-suite failure:

1. src/whatsmedi/operations/live-spines.test.ts — Gate 2. Required live RPC absent, PGRST202.
2. src/whatsmedi/crm/crm-action-production-e2e.test.ts — Gate 2. Repaired authorized route requires unapplied Gate 2 RPC; returns 500 Operational storage unavailable.
3. src/whatsmedi/crm/crm-transaction-production-e2e.test.ts — Gate 2. Same unapplied authorized transaction dependency; returns 500.

Remaining Gate 1 failures: NONE. Remaining non-Gate-2 failures: NONE. The live-dependent failures were not skipped or weakened.

Tests added: operations/spines.test.ts (10), operations/routes.test.ts (8), provider-experience/experience.test.ts (19), operations/live-spines.test.ts (1). Focused total also includes the existing 14 Control Room tests. Four existing CRM E2E files were updated to authenticate and/or use isolated synthetic fixtures without overwriting real configuration or conversation previews. Existing assertions for persistence and transaction state remain covered.

Build retains existing Next.js warnings for middleware/Edge deprecation and the parent package-lock location. No dependency upgrade was attempted.

## 7. E2E and demonstration

Provider E2E: LOCAL SQL/ROUTE PATH PASS; live Supabase provider E2E FAIL/BLOCKED. Not described as production E2E.
Authorization negative path: PASS locally, including persisted provider denial audit.
Value Event evidence: PASS locally.
Value Ledger read-back: PASS after local database reopen.
Audit/correlation evidence: PASS locally.

batch2-durable-readback.json contains the actual synthetic read-back used to render provider-demonstration.html through the production dashboard component. The screenshot whatsmedi-one-local-sql.png and http://127.0.0.1:3102 explicitly label this LOCAL SQL EVIDENCE. It is a captured view, not an authenticated live Supabase demonstration.

http://localhost:3000/build-control was checked in the browser: Gate 1 CLOSED, Gate 2 IN PROGRESS, Gates 3–8 NOT STARTED, evidence links accessible, existing health functionality preserved, no browser error logs. control-room-batch2.png captures the result. http://localhost:3000/provider correctly redirects unauthenticated access to sign-in.

## 8. Migrations, Git and boundaries

Created and locally executed, NOT applied to live Supabase:

1. supabase/migrations/20260926120000_whatsmedi_operational_spines.sql
2. supabase/migrations/20260926121000_whatsmedi_one_value_foundation.sql
3. supabase/migrations/20260926122000_whatsmedi_crm_authorized_transactions.sql

Read-only migration-preflight.sql and migration-readback.sql are prepared. Live private migration history and existing policies still require SQL-editor inspection. Gate 1's manually applied migration must not be replayed or assigned fabricated history. The new migrations are additive; transaction-table access is narrowed to the authorized server boundary. No destructive rollback or schema deletion was performed.

Exact Git snapshot: branch medcaregpt-platform-20260922; HEAD 84354f8af1c881dc0c7b1ec492088aa836b1834f; 23 tracked modified files, 386 individual untracked files, 0 staged. Includes substantial pre-existing work. See batch2-git-status.txt for every exact porcelain path and batch2-git-summary.json for counts. No commit or push.

Deferred: Gate 3 longitudinal/family context; Gate 4 operational AI briefing/workforce; Gate 5 real supply/referrals/fulfilment; Gate 6 production hardening/certification; Gate 7 deployment/scale; Gate 8 real-user pilot.

## 9. Remaining Gate 2 blockers and next slice

- Restore the signed-in Chrome Supabase SQL-editor connection, which timed out repeatedly. No direct migration credential is configured. Reconnection was requested while local work continued.
- Inspect history/policies, apply only the three new migrations in order, read back functions/RLS/schema and compare unchanged Gate 1 function definitions.
- Re-run live synthetic provider/patient spines, consent/isolation/replay and cleanup; rerun the three dependent failures and full regression.
- Demonstrate authenticated provider/browser operation against live Supabase. Verify the mobile OTP provider configuration separately; no SMS was sent in this batch.
- Wire and verify the recognised-provider handoff entry from a trusted signed WhatsApp context before claiming that integration. Do not alter the frozen Gate 1 chain for a superficial demo.
- Automated reminders, family, pipeline-to-journey synchronization and broader capability lifecycle are not promoted by these local spines. The 36-row matrix records each boundary.

Both spines are implemented and operational in the local SQL/production-service tests. They are NOT operationally proven on the configured live Supabase deployment yet. Newly E2E PROVEN capabilities: none. Gate 2 is not closed.

## 10. Verdict

🟡 IMPLEMENTED BUT GATE 2 EVIDENCE INCOMPLETE

