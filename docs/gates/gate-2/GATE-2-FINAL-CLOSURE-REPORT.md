# Gate 2 closure audit — NOT CLOSED

## Current authoritative update — 2026-09-26 15:57 Asia/Calcutta

**PREFLIGHT = PASS. Gate 2 remains NOT CLOSED.** The historical blocked-browser audit below is superseded for access, migration and schema-readback status by this update.

Codex located the existing cached Supabase CLI (2.117.0) and successfully reused its existing authenticated access. No new management token, password, login or app API key was created by this work. The CLI reported its normal “Initialising login role” step; its internal authentication mechanism was not modified. Chrome remains unavailable but is no longer required for SQL access. No manual external-interface operation was needed.

The live project listing confirmed `tyaittqixrzufrqbppqb`, **WhatsMedi's Project**, region `ap-southeast-1`, status `ACTIVE_HEALTHY`. The local project link and configured REST hostname agree. Live read-only preflight captured 50 migration-history entries, public schema columns/constraints, RLS, policies, grants, relevant function bodies/ACLs and triggers. Composite indexes were independently inspected. No conflicting Gate 2 objects/columns existed. Gate 1's three live function bodies match the frozen migration after excluding comments/formatting while preserving quoted SQL strings. Its manual-history condition was confirmed and left unchanged.

| Execution | Result | Evidence |
|---|---|---|
| Live preflight | PASS, no conflicting Gate 2 objects | [Catalog capture](evidence-20260926/live-closure-preflight.json), [assessment](evidence-20260926/live-preflight-assessment.json), [indexes](evidence-20260926/live-closure-indexes.json) |
| `20260926120000_whatsmedi_operational_spines.sql` | APPLIED; verification PASS before next migration | [Execution](evidence-20260926/live-migration-120000.json), [verification](evidence-20260926/live-verified-120000.json) |
| `20260926121000_whatsmedi_one_value_foundation.sql` | APPLIED; verification PASS before next migration | [Execution](evidence-20260926/live-migration-121000.json), [verification](evidence-20260926/live-verified-121000.json) |
| `20260926122000_whatsmedi_crm_authorized_transactions.sql` | APPLIED; verification PASS | [Execution](evidence-20260926/live-migration-122000.json), [verification](evidence-20260926/live-verified-122000.json) |
| Final live catalog read-back | PASS | [Full final catalog](evidence-20260926/live-after-122000.json), [prepared-query result](evidence-20260926/live-migration-readback.json) |
| PGRST202 removal | PASS; live service guard returns expected 42501 for nonexistent membership | [Credential-free read-only probe](evidence-20260926/live-readonly-probe.json) |
| Anonymous RPC access | Denied 42501 | Same probe |

All 19 new tables and the four existing CRM transaction tables now have RLS and no anon/authenticated table grants. Public operational/CRM/experience RPCs are executable only by postgres/service_role; renamed inner transaction/projection functions only by postgres. Existing table columns, constraints, policies and all captured pre-existing function definitions/ACLs were preserved. Gate 1 definition hashes remained unchanged after each migration. No existing objects were deleted or recreated. The new migrations were executed directly through the existing CLI query path, **not registered in schema_migrations**; history is unchanged. Their successful execution/read-back is recorded above. Do not replay them or use blanket db push.

Fresh Auth public settings returned HTTP 200 with **`external.phone = false`**: phone authentication is disabled in the exposed configuration. Private SMS-provider details have not been inspected; external SMS delivery remains untested. No SMS was sent or Auth configuration changed.

**Next-step authorization boundary:** the latest user instruction prohibits new credentials. The unchanged live-spines test creates one disposable synthetic Supabase Auth user with random credentials and an expiring CRM API key. The two unchanged CRM live tests also create expiring CRM keys. Therefore none of these tests, nor the full suite that includes them, was run after migration. No passing live test count is claimed. The last suite/typecheck/build numbers below remain historical checkpoint results, not final post-migration verification.

The single requested exception is permission to run the existing synthetic E2E/regression fixtures that create disposable Auth/API credentials and clean them up, with external Meta mocked and no real SMS. This is required by the user's latest no-new-credentials restriction, not by an invented tool requirement. No tests were weakened or rewritten.

The recognised-provider **trusted signed WhatsApp handler → summary/handoff** integration remains **unproven/unwired**. Applying migrations does not resolve it. Authenticated live `/provider` across seven compositions, complete live negative paths, OTP acceptance and final zero-failure regression/build also remain outstanding. Gate 1 is unchanged; Gate 3 has not started; no commit/push occurred.

## Historical audit before CLI recovery (retained for chronology)

Verdict: 🟡 GATE 2 NOT CLOSED. Phase 1 PREFLIGHT = BLOCKED.

This is a blocked closure audit, not a successful execution certificate. No application code, tests, migrations, Gate 1 files, or gate-status badges were changed during this closure attempt. No commit or push was performed.

## Repository identity

- Branch: `medcaregpt-platform-20260922`
- HEAD: `84354f8af1c881dc0c7b1ec492088aa836b1834f`
- Audit date: 2026-09-26, Asia/Calcutta. Exact capture timestamp and working-tree counts are appended below.
- Exact expanded working-tree status: [closure-git-status.txt](evidence-20260926/closure-git-status.txt). Includes pre-existing work; this attempt adds this report and its status snapshot only.

## Live preflight and migrations

Intended Supabase project: `tyaittqixrzufrqbppqb`, as recorded in the existing configured-project evidence and signed-in SQL Editor URL. Current live dashboard identity/environment could not be independently reverified: reconnecting the existing Chrome SQL Editor tab timed out after 20 seconds. Browser troubleshooting guidance was consulted; the user was asked to reconnect the extension.

The prepared [read-only preflight](evidence-20260926/migration-preflight.sql) was inspected but could not be executed. Current migration history, table definitions, policies, and Gate 1 function-definition hashes therefore remain unverified. No schema conflict can be ruled out. The known Gate 1 manually applied migration/history condition remains preserved; no history was fabricated or replayed.

All three migrations remain NOT APPLIED by this execution:

1. `20260926120000_whatsmedi_operational_spines.sql`
2. `20260926121000_whatsmedi_one_value_foundation.sql`
3. `20260926122000_whatsmedi_crm_authorized_transactions.sql`

[Migration read-back](evidence-20260926/migration-readback.sql): NOT RUN. Removal of PGRST202: NOT PROVEN. No live synthetic fixtures were created during this attempt. Phases 2–10 cannot be certified from this blocked preflight.

## Evidence assessment

| Requirement | Available evidence | Live closure status |
|---|---|---|
| Provider spine | Local SQL tests cover canonical identity, owner/mobile prerequisite, organisation/provider/clinic membership, activation, trial and service | NOT PROVEN live |
| Patient spine | Local SQL tests cover entry, consent, journey, task, need, service, pending appointment, action result, follow-up, outcome and closure | NOT PROVEN live |
| Consent | Local purpose enforcement, revocation and Patient 360 denial tests | NOT PROVEN live |
| Authorization/RBAC | Local role restrictions, cross-account denial and missing-membership audit tests | NOT PROVEN live |
| Replay/idempotency | Local identical/conflicting replay, rollback and revoked-trial nonreset tests | NOT PROVEN live |
| Audit/correlation | Local persisted command, timeline and audit records | NOT PROVEN live |
| Value Event | Local events tied to recorded operational actions and canonical sent-message evidence | NOT PROVEN live |
| Value Ledger | Local durable database reopen/read-back; no inferred revenue, acquisition or healthcare fulfilment | NOT PROVEN live |
| WhatsMedi One | Production component rendered from local SQL evidence; unauthenticated redirect previously verified | Authenticated live `/provider` and seven live compositions NOT PROVEN |
| Recognised-provider WhatsApp handoff | Local token/expiry/actor/account/replay tests; code search finds handoff creation in authenticated provider API and tests | Signed WhatsApp origin NOT PROVEN; no signed handler calls these functions |
| Public/private separation | Prior unauthenticated redirect and local permission checks | Complete three-level live access proof outstanding |
| Mobile verification code | Confirmed Auth phone prerequisite and existing OTP UI represented; synthetic administrative confirmation explicitly distinguished | Code evidence available, live configuration NOT VERIFIED |
| External SMS delivery | No real SMS sent | NOT VERIFIED |

The recognised-provider gap is independent of missing migrations: `recognisedProviderSummary` is only referenced by its definition and tests; `createProviderHandoff` is called by the authenticated provider experience route and tests. This does not establish a trusted signed WhatsApp origin. No new feature was added to manufacture that evidence.

The [Batch 2 contract](evidence-20260926/BATCH-2-CONTRACT.md) explicitly distinguishes synthetic confirmed-phone fixtures from external SMS delivery. External delivery remains outstanding, not silently waived. Because live OTP configuration and the complete signup prerequisite are unverified, mobile verification cannot contribute closure evidence; resolving delivery acceptance alone would not resolve the other blockers.

## Exact verification checkpoint (not rerun in this attempt)

Source: [saved verification summary](evidence-20260926/batch2-verification-summary.json), captured `2026-09-26T10:02:03.168Z`, and linked original logs. No tests were weakened, deleted, skipped or mocked away in this attempt.

- Full regression: 152 files; 149 passed, 3 failed. 1,298 tests; **1,295 passed / 3 failed**. No skipped tests recorded at the checkpoint.
- Focused: **4 files / 51 passed / 0 failures**.
- Gate 2/CRM/Control Room subset: **17 files / 72 tests passed / 3 failed**.
- Gate 1 regression: **42 files / 232 passed / 0 failed**.
- Typecheck: **PASS at checkpoint**, [log](evidence-20260926/batch2-typecheck.log).
- Production build: **PASS at checkpoint**, [log](evidence-20260926/batch2-build.log). A new final-state build was not run because required preceding live execution did not succeed.
- The three requested live tests: last result **0/3 passed**, not rerun before preflight/migration completion.

Every remaining failure is Gate 2:

| File | Failures | Classification / saved cause |
|---|---:|---|
| `src/whatsmedi/operations/live-spines.test.ts` | 1 | Gate 2; preflight gets PGRST202 instead of authorization denial because RPC is missing |
| `src/whatsmedi/crm/crm-action-production-e2e.test.ts` | 1 | Gate 2; missing operational/transaction RPC causes storage-unavailable HTTP 500 |
| `src/whatsmedi/crm/crm-transaction-production-e2e.test.ts` | 1 | Gate 2; missing operational/transaction RPC causes storage-unavailable HTTP 500 |

Gate 1 failures: zero. Non-Gate-2 failures: zero in the saved regression. Prior evidence recorded all eight frozen Gate 1 hashes unchanged; this attempt does not replace that evidence with a claim about current live function definitions.

## Remaining blockers and deferred work

1. Restore the signed-in SQL Editor connection, independently verify project/environment, and complete preflight with actual schema/history/policy/Gate 1 definition results.
2. Apply and verify the three migrations sequentially only after preflight PASS; prove read-back and disappearance of PGRST202.
3. Complete controlled live provider/patient E2E, negative paths, cleanup, and the exact three failing tests.
4. Demonstrate authenticated live WhatsMedi One for all seven provider types and role restrictions.
5. Prove recognised-provider handoff originates in trusted signed WhatsApp context; current code references do not establish it.
6. Inspect live Auth OTP configuration and explicitly resolve external-delivery acceptance under the existing contract.
7. After successful live execution, rerun typecheck, focused tests, Gate 1 regression, full zero-failure suite and final production build.

Gate 1 remains CLOSED under its existing immutable closure evidence. Gates 3–8 remain NOT STARTED: Health OS operational layer; MedCareGPT/Agent/provider E2E; real healthcare supply; security/privacy/clinical safety gate; deployment/reliability/scale; controlled real-user pilot. No Gate 3 implementation began. MedCareGPT Briefing and unimplemented Gate 4/5 capabilities remain unavailable. Local fixtures do not close Gate 2.

Working-tree capture: 2026-09-26T15:45:20.3250983+05:30. Tracked changed entries: 23; individual untracked files: 388; staged entries: 0. Full exact paths and porcelain states are in closure-git-status.txt.

Fresh local SHA-256 verification at this capture: all eight frozen Gate 1 evidence files match their protected hashes. This verifies local evidence integrity only; live Gate 1 function definitions remain pending SQL preflight.

Latest post-CLI-recovery Git capture: 2026-09-26T15:57:29.6396098+05:30; tracked changed entries 23; individual untracked files 405; staged entries 0. Exact current status: evidence-20260926/closure-git-status.txt. Branch/HEAD unchanged.
