# Gate 1 production composition — continuation closure

**GATE 1 = CLOSED / GREEN**, verified 2026-09-26, Asia/Calcutta. This decision follows the continuation request's closure rule: all Gate 1 requirements pass; a strictly unrelated Gate 2 prerequisite failure remains visible. The repository-wide suite is not fully green.

Evidence applies to the uncommitted working tree at `C:\Users\pc\WhatsMedi\wacrm`, branch `medcaregpt-platform-20260922`, base HEAD `84354f8af1c881dc0c7b1ec492088aa836b1834f`. Prior repairs and existing work were preserved. No Gate 2 features, commits, or application deployment were performed. The additive Gate 1 database migration was applied to the configured Supabase project.

## Production entry and behavior

The existing signed WhatsApp webhook (`src/app/api/whatsapp/webhook/route.ts`) already dispatches `/health` messages to `handleWhatsAppHealthRequest`. That existing application boundary now recognizes:

```text
/health appointment.request {"providerId":"<provider UUID>","scheduledAt":"2026-10-01T10:00:00+05:30","appointmentType":"consultation","confirmed":true}
```

The webhook supplies account, verified contact actor and message correlation. Message content cannot replace these trusted fields or grant consent. An optional `idempotencyKey` binds retries; otherwise the message correlation is used. Only patient/self `appointment.create` is supported in this composition. Existing health-information behavior remains intact.

The runtime resolves the canonical person, requires an active, already-persisted patient/self `appointment_booking` authorization, loads authorized Health Context, selects the actual MedCareGPT appointment agent, invokes AgentRuntime and its capability gate, then invokes the governed action orchestrator/executor and existing CRM appointment adapter. The agent capability was added alongside this implemented executor, not as a test-only permission bypass.

The default adapter creates an attributable local request and returns **pending**. `completed` at the action level means the request was processed, not that a provider confirmed it. Adapter responses accepted/confirmed/rejected/failed are preserved and tested at the legitimate external boundary. No external healthcare booking or WhatsApp message was sent during verification.

## Canonical boundary acceptance

All paths below are relative to the absolute repository root above. Every row is implemented, production-wired and verified; the SQL composition and live composition tests exercise the same runtime used by the application.

| Boundary | Exact source | Verification / durable evidence |
|---|---|---|
| Application caller | `src/app/api/whatsapp/webhook/route.ts`; `src/whatsmedi/agent-runtime/whatsapp-health-adapter.ts` | Existing signed-webhook dispatch tests; composition E2Es enter `handleWhatsAppHealthRequest` |
| Identity | `src/whatsmedi/identity/service.ts`; `src/whatsmedi/identity/supabase-repository.ts`; `src/whatsmedi/medcaregpt/gate-1-production-runtime.ts` | Canonical actor/channel checks; invalid identity denied; live identity read-back test |
| Consent | `src/whatsmedi/health-context/supabase-repository.ts`; runtime above; `supabase/migrations/20260926090000_whatsmedi_action_execution.sql` | Existing purpose-scoped authorization consumed; absent/revoked/expired/future grants denied; grant snapshot persisted; SQL rechecks immediately before local write |
| Health Context | `src/whatsmedi/health-context/service.ts`; `access-policy.ts`; `authorization-policy.ts` | Real context service checks active membership and scopes context; denied membership prevents write |
| MedCareGPT | `src/whatsmedi/medcaregpt/factory.ts`; `registry.ts`; `router.ts`; production runtime | Actual factory/registry/router selection recorded in durable trace |
| Agent | `src/whatsmedi/agent-runtime/runtime.ts`; `agents/appointment.ts` | Actual AgentRuntime invocation and result recorded, not metadata-only selection |
| Safety / policy | `src/whatsmedi/agent-runtime/capability-gate.ts`; `src/whatsmedi/medcaregpt/action-orchestrator.ts` | Purpose/capability/lifecycle/confirmation checks; unsupported action denied; earlier policy repairs preserved |
| Action executor / idempotency | `src/whatsmedi/medcaregpt/action-execution.ts`; production runtime; migration above | Unique account/key durable claim, payload fingerprint, concurrent independent runtimes, disk reopen, replay after consent revocation; no duplicate healthcare writes |
| Provider / adapter | `src/whatsmedi/medcaregpt/healthcare-action-handlers.ts`; `whatsmedi-crm-appointment-adapter.ts`; migration above | Real local adapter SQL inserts one appointment; pending result; accepted/confirmed/rejected/failed and exception contracts exercised at adapter boundary |
| Result | runtime and `finish_whatsmedi_action` in migration above | Authoritative result stored in `whatsmedi_action_executions`, read after execution, returned unchanged by independent runtimes |
| Follow-up | `finish_whatsmedi_action`; existing `whatsmedi_follow_ups` | Stable execution ID creates exactly one provider-confirmation or appointment-follow-up row; live and disk read-back |
| Audit | `src/whatsmedi/ai-gateway/repository/usage-repository.ts`; migration above | Existing `whatsmedi_ai_audit` stores claim, denial/replay, final trace and result with actor/person/contact, consent, agent/policy, provider outcome, follow-up, correlation/key and timestamps |

## Persistence and failure semantics

`20260926090000_whatsmedi_action_execution.sql` adds only the durable execution ledger and three service-role-only RPCs. It reuses existing authorizations, appointments, follow-ups and AI audit tables. New table RLS blocks client access. Claim plus claim audit are atomic. Result completion plus follow-up plus final audit are atomic. An audit insertion failure rolls back completion and follow-up. A crash after a provider write leaves an executing claim; retry returns `requires_human` rather than performing another write. No automatic lease expiration can duplicate an ambiguous external operation.

The default adapter rechecks consent, membership and active identity mapping inside the same PostgreSQL transaction as the local appointment write. It never changes real patient consent. Consent provisioning remains an existing authorization-management responsibility; the command fails closed without a valid persisted grant.

Migration was applied successfully in an explicit SQL-editor transaction to the configured project `tyaittqixrzufrqbppqb`. Subsequent live test RPC execution and read-back verify installation. This was a manual SQL application, not a Supabase CLI migration-history operation; reconcile migration history before a later CLI deployment rather than blindly applying it twice.

## E2E proof and exact commands

1. `npm test -- src/whatsmedi/medcaregpt/gate-1-production-real-e2e.test.ts` — **1 file, 24 tests passed**. `composition-sql-final.log`.
   - Real production components above database transport, actual PostgreSQL migrations and disk persistence using PGlite. `src/whatsmedi/medcaregpt/testing/action-database.ts` only replaces infrastructure transport/basic platform bootstrap. It is not an alternative application runtime.
   - Read-back of execution/result, appointment, follow-up, audit; close/reopen database and new runtime replay; concurrent claims; mismatched payload; identity/consent/action denials; provider statuses/failure; final persistence failure; audit rollback; authenticated role denied privileged RPC.
2. `npm test -- src/whatsmedi/medcaregpt/gate-1-production-live-e2e.test.ts` — **1 file, 1 test passed**. `composition-live-final.log`.
   - Real configured Supabase, real application health adapter and default CRM adapter. A uniquely labelled synthetic contact/person/grant is used; one pending appointment, result, follow-up and full final audit are read back; two fresh runtimes replay without duplicates; revoked consent denies replay. Test cleans up its synthetic rows. No real patient grants are modified.
3. `npm test -- src/whatsmedi/medcaregpt src/whatsmedi/identity src/whatsmedi/health-context src/whatsmedi/agent-runtime src/whatsmedi/action-engine src/whatsmedi/crm/crm-person-identity-production-e2e.test.ts src/app/api/whatsapp/webhook/route.test.ts` — **42 files, 232 tests passed**, exit 0, zero skipped. `continuation-targeted-final.log`.
   - Includes existing live identity persistence/read-back, consent/context, provider/action, replay, follow-up/audit, webhook and preserved earlier repairs.
4. `npm run typecheck` — **PASS**, exit 0. `continuation-typecheck.log`.
5. `npm test` — **146 files passed, 1 suite failed / 147; 1,242 tests passed, 4 skipped / 1,246**, exit 1. `continuation-full-tests.log`. All Gate 1 tests pass, including the final provider-exception audit addition made after the targeted run.
6. `npm run build` — **PASS**, exit 0, compilation, TypeScript and route generation. `continuation-build.log`. Existing middleware/Edge deprecation and workspace-root warnings remain unrelated.

## Separately retained Gate 2 prerequisite failure

`src/whatsmedi/crm/crm-runtime-write-e2e.test.ts:56` queries `accounts(id, owner_id)` in setup; the existing live schema lacks `owner_id`. It raises at line 62 before any of its four test bodies. This is the same error recorded in prior `final-tests.log` and `PRE-CONTINUATION-CLOSURE-REPORT.md`. The Gate 1 migration does not alter accounts, and this continuation did not edit the test or implement its Gate 2 features. No skip directive was added; Vitest reports skipped bodies because setup failed. The previous localhost-dependent Gate 2 test passed in this final run. Gate 1 closure does not assert Gate 2 completion or repository-wide green.

## Changes and remaining operating limits

Continuation source changes: `src/whatsmedi/agent-runtime/whatsapp-health-adapter.ts`, `src/whatsmedi/agent-runtime/agents/appointment.ts`, `src/whatsmedi/medcaregpt/gate-1-production-runtime.ts`, `action-execution.ts`, `healthcare-action-handlers.ts`, `whatsmedi-crm-appointment-adapter.ts`, `gate-1-production-e2e.test.ts`, `gate-1-production-real-e2e.test.ts`, new `gate-1-production-live-e2e.test.ts`, new `testing/action-database.ts`, the new migration, and `package.json` / `package-lock.json` (PGlite dev dependency). Full paths and hashes are in `continuation-changed-files.json`. Earlier changes remain preserved.

This closes the canonical appointment-request chain, not every healthcare action or a live external provider integration. External provider acceptance is adapter-boundary contract proof; production default remains pending. Follow-up persistence is proven; follow-up delivery workers and broader journey products are outside this Gate 1 scope. Ambiguous claims require operator reconciliation. Source is verified locally but not committed or deployed. These limits are explicit and do not substitute false provider confirmation or pretend full-suite success.

Earlier closure report, verification JSON and all failed/intermediate logs are retained. `GAP-ANALYSIS.md` is historical baseline evidence, superseded for current acceptance by this report.
