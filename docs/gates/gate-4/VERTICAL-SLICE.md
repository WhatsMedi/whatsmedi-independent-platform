# Gate 4 selected slice — signed appointment coordination

Gate 1–3 historical evidence remains frozen. Gate 4 is OPEN. The approved Gate 4 migration is applied; the hosted certification run stopped after 28 checks and its synthetic actors are retired. See CLOSURE-REPORT.md. Gate 5 is not started.

The minimum slice is the existing explicit patient appointment intent, extended as `/health workflow.appointment {providerId, serviceId, scheduledAt, appointmentType, confirmed, idempotencyKey}` on the signed WhatsApp webhook. Deterministic MedCareGPT routing is the canonical intelligence entry; this slice does not claim an LLM made a clinical decision. No new agent framework or general database tool is introduced.

The webhook verifies HMAC, persists the customer message, resolves its account/contact/conversation and invokes `handleSignedGate4Inbound`. That handler independently verifies the signed envelope, exact persisted message, channel/account and sender/contact binding. It rejects caller-supplied authority/result fields. The existing production composition resolves canonical identity, checks patient-self appointment consent and authorized Health Context, then loads account-scoped provider/service and journey context. Its real registry/router, AgentRuntime/capability gate, Action Catalog, MedCareActionOrchestrator, ActionExecutor and healthcare handler call the Gate 4 CRM request adapter using a durable claim. Direct adapter execution without a claim is rejected.

The adapter invokes a narrow SQL wrapper that rechecks consent/identity/provider/service eligibility and calls the existing durable CRM appointment transaction. It returns only a pending request, never a fabricated provider confirmation. The Gate 4 finalizer checks that the authoritative appointment exists and matches the result, then atomically uses the existing finalizer and adds a linked CRM confirmation task and operational timeline event. Existing follow-ups and Health OS next actions expose pending coordination. Independent provider read-back uses actual account authorization and care-coordination consent via Patient 360/Health OS. Patient appointment context and provider Health OS access are separate authorizations; provider credentials never impersonate the patient.

The generic HealthcareActionEngine was inspected but is not the canonical appointment composition used by the existing application. Inserting a second engine would duplicate policy/execution paths; the existing MedCareActionOrchestrator/ActionExecutor remains authoritative for this slice.

Local PostgreSQL uses the existing on-disk PGlite fixture with actual migration SQL and production TypeScript. Only the PostgREST transport and Auth fixture infrastructure are synthetic. HMAC verification, identity, policies, routing, runtime, executor, adapters, CRM transactions and durable read-back are real. Database faults are injected only into disposable local databases. Local role-denial checks do not claim hosted RLS proof. The partial hosted run and verified cleanup are recorded separately; independent sessions and remaining hosted authorization checks are still unproven.

## Local migration proposal

`supabase/migrations/20260927110000_whatsmedi_gate4_operational_execution.sql`: four new functions (`whatsmedi_gate4_context`, `create_whatsmedi_gate4_appointment`, `finish_whatsmedi_gate4_action`, internal `whatsmedi_gate4_history_guard`) and two narrowly scoped terminal-history triggers on existing action executions/events. No new tables, columns, indexes, RLS policies, or replacement of Gate 1–3 functions. Three canonical RPCs grant EXECUTE only to service_role; the internal trigger helper explicitly denies direct EXECUTE, including service_role. History triggers affect only Gate 4-tagged records.

The proposal is necessary for race-safe eligibility, authoritative completion checks and atomic CRM/task/timeline finalization. Provider confirmation is outside this local CRM adapter and remains Gate 5 scope. A failed/ambiguous finalization leaves an executing claim requiring human reconciliation; retries do not repeat the provider write. No destructive automatic recovery is implemented or claimed.

## Verified checkpoint — 27 September 2026

Final offline regression: 147 files / 1,366 tests passed, zero failures, including 12 Gate 4 E2E cases. Typecheck and production build exited 0. This was the earlier local checkpoint. The subsequent bounded hosted run failed during consent fixture preparation; see CLOSURE-REPORT.md for current evidence. Detailed actual results and boundaries: `docs/gates/gate-4/CLOSURE-REPORT.md`. Exact proposed hosted run: `docs/gates/gate-4/HOSTED-EXECUTION-PLAN.md`. Current Control Room: 3 CLOSED / 1 IN PROGRESS / 4 NOT STARTED.

