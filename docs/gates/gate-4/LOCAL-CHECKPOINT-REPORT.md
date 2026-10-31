# Gate 4 — OPEN: hosted authorization checkpoint

27 September 2026. Gate 4 is implemented and locally verified for the selected appointment-coordination slice. **Hosted Gate 4 execution, independent authenticated read-back and cleanup are NOT PROVEN.** No Gate 4 hosted mutation has been executed. Gate 1–3 remain CLOSED. Gate 5–8 remain NOT STARTED.

## Actual verification

- Final authorized offline regression: **147 files / 1,366 tests PASS, zero failures**, `regression.log`. Includes the 12 Gate 4 SQL/production-runtime E2E cases, webhook routing/replay wiring, Gate 1–3 and Control Room regression tests.
- Earlier targeted subset: 5 files / 68 tests PASS, `final-targeted.log`; this preceded the additional malformed-envelope test, which passed in the final full offline regression. Earlier standalone Gate 4 run was 11/11, `local-e2e.log`. Counts describe distinct runs and must not be added together.
- Final TypeScript typecheck: exit 0, `typecheck.log`.
- Final production build: exit 0, `build.log`. The existing Edge-runtime static-generation warning remains informational.
- Hosted-mutating/hosted-dependent test files were deliberately not executed before the required authorization. Exact exclusions are in `test-scope.json`. This is not a claim that the unrestricted hosted-plus-local repository suite passed.
- Frozen Gate 1/2 evidence: 167 file hashes unchanged. Gate 3's nine hashed closure artifacts validate through the canonical evaluator; localhost still reports its historical closure. `frozen-evidence-check.json`.
- Actual localhost `/api/build-gates` reports **3 CLOSED / 1 IN PROGRESS / 4 NOT STARTED**, Gate 4 OPEN and Gate 5 locked: `control-room.json`. No local result is promoted to hosted certification.

## Certified local chain and limits

The real signed-handler → identity/account/self-consent/Health Context → deterministic MedCareGPT → registered appointment agent/runtime/capability policy → action catalog/orchestrator/executor → durable claim → provider/service eligibility → CRM pending appointment → authoritative result/follow-up/task/event/audit path passes against the actual SQL migrations in an on-disk PostgreSQL-compatible PGlite database. Reopening that database reconstructs Patient 360/Health OS, timeline and deterministic follow-up Next Best Action. This is local persistent read-back, not hosted independent-process proof.

Provider boundary is an actual local CRM appointment request, **pending provider confirmation**. No external healthcare transaction, LLM clinical conclusion or real WhatsApp delivery is claimed. The Next webhook routing test uses a mocked signed-handler boundary to prove dispatch and delivery replay suppression; the separate Gate 4 E2E tests exercise the real signed handler, HMAC, architecture and SQL. These are distinct proofs; they do not claim a hosted real Meta delivery.

Negative cases cover unsigned/malformed envelope, spoofed account/contact/channel, caller-supplied authority/result, unsupported action, missing confirmation, malformed date, wrong provider/service, missing/expired/future/revoked consent including replay, forbidden adapter/executor invocation, anon/authenticated SQL privilege denial, fabricated completed/provider-confirmed results and immutable terminal ledger/event history. Existing routing/capability/action policy tests pass in the full offline suite.

Same-key concurrency produces one effect; changed payload conflicts. Local injected adapter failure yields failed status. Injected CRM-task failure rolls back result/follow-up/task/event/audit finalization while retaining the earlier pending appointment and executing claim for reconciliation. Replay does not repeat the write or falsely succeed. Hosted database fault triggers are not proposed.

## Repairs and preservation

Inherited canonical domains and default Gate 1 composition are preserved. Gate 4 adds optional operational context/finalization hooks to the existing production runtime, a narrow adapter, signed inbound handler and additive webhook branch. The first local integration exposed missing Health OS `bookingState` metadata in the inherited appointment record shape; the Gate 4 wrapper now records pending booking state and service reference. No frozen migration or historical closure evidence was rewritten. Existing dirty work was not staged, committed, reverted or discarded.

New local migration `20260927110000_whatsmedi_gate4_operational_execution.sql` defines four functions and two scoped history triggers, with no new tables/columns/indexes/RLS policies and no replacement of Gate 1–3 functions. Three RPCs are service-only; the trigger helper has no direct service-role EXECUTE. Application identity, consent, provider/service and durable-claim authorization remain mandatory. Source hashes are in `source-hashes.json`.

## Read-only hosted preflight and mandatory next action

Verified project `tyaittqixrzufrqbppqb`, healthy, ap-southeast-1. Catalog snapshot confirms required existing tables and canonical claim/create/finish functions; ledger/appointments/CRM actions are service-only with RLS enabled. Health-event/consent tables also enable RLS and expose no direct ordinary-user policy in the inspected catalog. This metadata is not hosted behavioral proof. There are 51 predecessor history entries, latest Gate 3 version 20260927090000, zero Gate 4 functions, and zero proposed identity collisions. Optional predecessor 20260926140000 is not applied or needed by this slice.

The sole next authorization request is specified in `HOSTED-EXECUTION-PLAN.md`. It covers one hash-guarded additive migration and a bounded run using exactly two synthetic Auth actors, one synthetic patient/provider/service chain, ordinary-role isolation checks, independent read-back, manifest cleanup/retirement and credential invalidation. `apply-authorized-migration.ps1` has only been syntax-checked, not executed. Stop here before any new hosted mutation. Unknown hosted criteria remain unknown; Gate 4 cannot close from this report.
