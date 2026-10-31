# Gate 4 continuation — 3 October 2026

Gate 4 remains OPEN / IN PROGRESS. Gates 1–3 remain CLOSED; Gates 5–8 remain NOT STARTED. The bounded signed appointment coordination certification and its cleanup completed successfully. This is not certification of every requirement in the user's broader Gate 4 closure contract.

## Current hosted truth

Read-only reconciliation used Supabase's `/database/query/read-only` endpoint, with `transaction_read_only=on`, on project `tyaittqixrzufrqbppqb`. Branch remains `medcaregpt-platform-20260922`, HEAD `84354f8af1c881dc0c7b1ec492088aa836b1834f`.

Initial fresh reads found both original synthetic actors banned with zero sessions/tokens, but owner profiles, active synthetic provider/service, two active consents, four messages and one inert configuration. Thus the September cleanup was stale and the continuation's cleanupPending flag was accurate. Two terminal executions and six health events remained. Schema and all 52 history entries matched the historical checkpoint; migration 20260927110000 exists exactly once. The migration's local SHA-256 is F848A2AD1572CD1CB0441B3CBD16F057599D64ED9364A5DE176FC818AA305512. No migration was executed.

The initial fingerprint comparison differed only for messages: all four were individually verified against the manifest and synthetic conversation. No unrelated change was established. After cleanup all 77 fingerprints match the pre-continuation baseline exactly.

## Executed continuation

Reused the existing corrected `gate4-resume.case.ts`, `gate4-reader.case.ts` and hosted configuration without changing their code. The previous failure wrapper replaced every RPC query builder with a Promise, breaking identity lookup before the intended downstream barrier. The inherited correction forwards all other RPC builders unchanged and intercepts only the context RPC response. It does not fabricate a database response.

Command: `GATE4_RESUME=1 GATE4_REMAINING=1 node node_modules/vitest/vitest.mjs run --config src/whatsmedi/medcaregpt/testing/gate4-hosted.config.ts` (PowerShell environment assignments). Exit 0, one test passed. The original 28 and continuation 22 passing checks were not rerun. Nine new checks passed:

- Actual service eligibility loss produces a failed execution.
- No appointment, CRM task or follow-up is created for that failed execution (three checks).
- Failure timeline records failure without provider confirmation.
- Failed terminal replay does not retry the provider write.
- Hosted false-success/provider-confirmation rejection and finalizer atomicity.
- Outer rollback removes all generated graph rows.
- Independent child process, independently authenticated, reconstructs durable state and audit.

Total recorded named assertions: 59, across three attempts. The first two attempts remain recorded as failed test runs with passing assertions before their respective harness failures. No historical failure is relabeled as a passing run.

Provider boundary: CONTROLLED-SYNTHETIC, authoritative persisted CRM request pending provider confirmation. No real Meta delivery, SMS, email, booking, provider acceptance or healthcare fulfilment occurred. The rollback probe used only synthetic IDs inside explicit rollback and installed no triggers/schema changes.

## Cleanup

`cleanup-verification.json` records PASS from fresh hosted reads: both actors banned, viewer roles, zero sessions and refresh tokens; zero disposable messages/configuration; no active synthetic consents/providers/services. Five remaining messages and one inert configuration were removed. Three executions (two completed pending requests and one failed action), seven events and required linked rows remain. Before/after hashes prove immutable execution/event rows unchanged; original pre-continuation immutable rows also match. Retained resource IDs match the pre-cleanup inventory. All 77 unrelated fingerprints match, schema is unchanged, migration history is unchanged.

The first cleanup request was rejected before SQL execution because PowerShell serialized the query as an object. Explicit string conversion corrected the request; the transaction then returned successfully and was independently verified. No uncertain transaction was retried. The historical resume result's cleanupPending field describes the runner's exit, and is superseded by the fresh cleanup verification. The live manifest now records CERTIFIED_RETIRED and points to that verification; its pre-update state is preserved here.

## Mandatory closure coverage that remains unproven

The existing `G4.1-G4.10 composed trace` assertion in `src/whatsmedi/medcaregpt/testing/gate4-hosted.case.ts` checks thirteen stage names. It does not prove all ten user requirements merely by its label.

1. **MedCareGPT → WhatsMedi Next → governed authorization:** the executed production runtime deterministically routes an explicit appointment command to the appointment agent and constructs a durable execution request. No distinct NextCandidate/recommendation state or recommendation-to-authorization transition is established by this hosted trace. The later Health OS `follow_up_due` read-back is not evidence of that earlier decision stage.
2. **Full AI Agent CRM operational loop:** the executed slice proves authorized Patient 360/journey context reads and creation/read-back of appointment, provider-confirmation task, follow-up, timeline and audit. It does not certify the governed agent creating/updating journey state, updating tasks, required escalation, or recording a separate operational outcome through CRM capability contracts. The journey was fixture-provisioned via `operate`, and the child merely checks its presence. Direct fixture provisioning is not proof of an agent capability write. Reminders are not claimed; existing Gate 2 reminder debt is not reopened.
3. **Full composed healthcare loop:** the current evidence proves a pending request/failure and operational follow-up, not a completed healthcare outcome or a Next re-evaluation. The requested diabetes-health-check scenario is not the executed synthetic consultation command.

G4.2/G4.3/G4.5/G4.7/G4.8 have scoped routing/capability/catalog/executor/provider-boundary evidence. G4.6 has substantial passing identity/consent/purpose/authorization/isolation and confirmation-control negatives. G4.1/G4.4/G4.9/G4.10 remain partial against the full requested chain. No PASS is inferred from terminology, stage count, or inherited Gate 1–3 closure.

No architecture redesign or unreviewed new hosted path was attempted to bridge these gaps. Gate 4 cannot honestly be marked CLOSED from this bundle. This is an unresolved closure-contract/evidence mismatch, not a need to replay the migration or repeat the 59 passing checks. Build Control keeps 3 CLOSED / 1 IN PROGRESS / 4 NOT STARTED and now describes this actual blocker rather than the obsolete expired-consent error.

## Final local verification

See `regression/` for exact commands, exit codes and logs. The complete repository offline scope uses the existing 16 exclusions in `docs/gates/gate-4/test-scope.json`, preventing unrelated hosted writes. Historical hosted Gate 1–3 tests were not replayed. This is not a claim that every unrestricted repository test ran.

- Offline Gate 1–4 regression: 147 files / 1,366 tests passed, exit 0.
- Targeted Gate 4 E2E plus Build Control: 2 files / 14 tests passed, exit 0 (12 Gate 4 E2E cases).
- Typecheck: exit 0.
- Production build: PASS, exit 0, recorded in `regression/build-approved-result.json` and `regression/build-approved.log`; the sandbox attempt failed fetching the existing Google Inter font and is preserved in `regression/build.log`.

## Evidence index

- Initial hosted truth: `current-state.json`, `inventory.json`, `schema.json`, `history.json`, `fingerprints.json`, `comparison.json`.
- Exact inherited state: `inherited-*.json`, `executed-resume-source.txt`, `executed-reader-source.txt`.
- New hosted run: `remaining-hosted.log`; canonical runner outputs in `../hosted-execution/resume-result.json`, `atomicity-result.json`, `independent-readback.json`.
- Pre/post cleanup truth: `before-cleanup/`, `after-cleanup/`, `cleanup-plan.json`, `cleanup.sql`, `cleanup-response.json`, `cleanup-verification.json`.
- Local verification: `regression/`.
- Final evidence hashes and result summary: `evidence-sha256.json`, `verification-summary.json`.

No commit, push, destructive Git operation, predecessor migration, real-patient mutation, external communication or Gate 5 work occurred. Existing source and historical evidence were preserved.
