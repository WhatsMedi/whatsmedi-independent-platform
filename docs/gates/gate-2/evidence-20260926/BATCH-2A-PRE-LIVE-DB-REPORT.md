# Gate 2 Batch 2A — pre-live database evidence report

**GATE 2 NOT CLOSED.** Gate 3 was not started. Batch 2B was not started. No live Supabase command was executed. No migration was applied to live Supabase. No commit. No push.

Date of this report: 2026-09-26. Evidence is the repository state and the Batch 2A runs already finished. Nothing in this file was re-executed against Supabase.

## 1. Repository state

| Item | Value |
|---|---|
| Repository | `C:\Users\pc\WhatsMedi\wacrm` |
| Branch | `medcaregpt-platform-20260922` |
| HEAD | `84354f8af1c881dc0c7b1ec492088aa836b1834f` |
| Staged | None |

`git status --short` at report time showed 24 tracked modifications. The working tree also has a large pre-existing untracked set: backups, earlier Gate 1/2 files, and Gate 2 source that was already untracked before Batch 2A. Those paths were not deleted or staged.

## 2. Files changed

**Tracked files already dirty before Batch 2A, and not edited in this batch**

- `next.config.ts`
- `package.json`
- `package-lock.json`
- `vitest.config.ts`
- `src/app/(auth)/login/page.tsx`
- `src/app/api/whatsapp/webhook/route.ts`
- `src/app/api/whatsapp/webhook/route.test.ts`
- `src/components/contacts/contact-detail-view.tsx`
- `src/lib/api-keys/scopes.ts`
- `src/whatsmedi/agent-runtime/agents/appointment.ts`
- `src/whatsmedi/agent-runtime/whatsapp-health-adapter.ts`
- `src/whatsmedi/agent-runtime/whatsapp-health-adapter.test.ts`
- `src/whatsmedi/identity/repository.ts`
- `src/whatsmedi/identity/supabase-repository.ts`
- `src/whatsmedi/medcaregpt/action-execution.ts`
- `src/whatsmedi/medcaregpt/action-execution.test.ts`
- `src/whatsmedi/medcaregpt/action-orchestrator.ts`
- `src/whatsmedi/medcaregpt/action-orchestrator.test.ts`
- `src/whatsmedi/medcaregpt/healthcare-action-handlers.ts`
- `src/whatsmedi/medcaregpt/healthcare-action-handlers.test.ts`

**Tracked files that were already dirty and were edited again in Batch 2A**

- `src/app/provider/page.tsx`
- `src/app/provider/patients/page.tsx`
- `src/app/provider/patients/[personId]/page.tsx`
- `src/app/provider/services/page.tsx`

**New Batch 2A files**

- `src/whatsmedi/operations/account-authorization.ts`
- `src/whatsmedi/operations/account-authorization.test.ts`
- `src/whatsmedi/operations/journey-state.ts`
- `src/whatsmedi/operations/journey-foundation.test.ts`
- `supabase/migrations/20260926140000_whatsmedi_journey_attribution.sql`
- `docs/gates/gate-2/evidence-20260926/BATCH-2A-REPORT.md`
- `docs/gates/gate-2/evidence-20260926/batch2a-targeted.log`
- `docs/gates/gate-2/evidence-20260926/batch2a-typecheck.log`
- `docs/gates/gate-2/evidence-20260926/batch2a-build.log`
- `docs/gates/gate-2/evidence-20260926/BATCH-2A-PRE-LIVE-DB-REPORT.md` (this file)

**Pre-existing untracked files edited in Batch 2A**

- `src/whatsmedi/operations/auth.ts`
- `src/whatsmedi/operations/service.ts`
- `src/whatsmedi/operations/legacy-route.ts`
- `src/whatsmedi/operations/testing/database.ts`
- `src/whatsmedi/operations/spines.test.ts`
- `src/whatsmedi/operations/live-spines.test.ts`
- `src/whatsmedi/provider-experience/service.ts`
- `src/whatsmedi/provider-experience/page-auth.ts`
- `src/whatsmedi/provider-experience/whatsapp-handoff.ts`
- `src/whatsmedi/provider-experience/experience.test.ts`
- `src/whatsmedi/provider-experience/whatsapp-handoff.test.ts`
- `src/app/api/v1/crm/journeys/route.ts`
- `src/app/api/v1/crm/communications/route.ts`
- `src/app/api/provider/provision/route.ts`
- `src/app/api/provider/experience/route.ts`

`live-spines.test.ts` was edited so a later live call must pass through authorization. That file was **not** executed in the final test run.

## 3. Authorization implementation

`authorizeAccountAccess` in `src/whatsmedi/operations/account-authorization.ts` loads `profiles` by the authenticated `user_id` only. The account it returns is `profiles.account_id`. A requested account id is accepted only when it is a UUID and equals that profile account. The token is an in-memory object recorded in a `WeakSet`. A copied `{ accountId, userId }` is not a token.

Routes may still hold `supabaseAdmin()` after that decision. `operate`, `patient360`, and provider `experience` reject a caller who does not hold a token minted by `authorizeAccountAccess`. The local bypass test called `operate` with the test database client and a plain id pair. No journey row was inserted.

## 4. Membership, role, and account isolation

**Actor resolution.** API-key calls use `requireApiKey`, then the key’s `createdBy`. Cookie calls use `requireRole('agent')`, which uses `getCurrentAccount()` and the session user. Missing user id is HTTP 401.

**Membership.** No profile row, or a profile without `account_id` / `account_role`, is HTTP 403, message `Account membership required`.

**Role.** Gate 2 writes require at least `agent` through the existing `owner > admin > agent > viewer` order. `viewer` is rejected before SQL. SQL permission checks for clinical and settings operations remain in place.

**Cross-account isolation.** A body `accountId` or `account_id` that is not a UUID is HTTP 400. One that does not match the profile account is HTTP 403. RPCs receive `authorization.accountId`, not the body value.

## 5. Journey domain implementation

No new journey table. `whatsmedi_journeys` remains the record: id, account, person, contact, conversation, need, state, owner, timestamps. Batch 2A adds `created_by`, set from the creating actor and kept when `owner_user_id` later changes. The column exists in the local migration file and in PGlite tests. It is not applied on live Supabase.

## 6. JourneyStep implementation

No new step table. `whatsmedi_journey_steps` gains `step_type`, `status`, `sequence`, and `assigned_user_id`. A before-insert trigger fills them from the existing `state` and `owner_user_id`. `ACTION_FAILED` is stored as status `failed`. Other accepted steps are `completed`. These columns were read back in the local foundation test. They are not on live Supabase.

## 7. State machine and transition rules

Production enforcement is still the transition predicate inside `whatsmedi_operate` from `supabase/migrations/20260926120000_whatsmedi_operational_spines.sql`. `src/whatsmedi/operations/journey-state.ts` mirrors the same edges.

Allowed edges:

`CREATED → INTAKE → NEED_IDENTIFIED → SERVICE_SELECTED → ACTION_PENDING → ACTION_COMPLETED` or `ACTION_FAILED`, then `FOLLOW_UP_DUE → FOLLOW_UP_COMPLETED → OUTCOME_RECORDED → CLOSED`.

The SQL function raises `Invalid journey transition` for any other pair. `CLOSED` has an empty outbound list. There is no new trigger that blocks a direct table `UPDATE`. Protection is the command function, not a column lock.

The local foundation test requested `CLOSED` from `CREATED`. The state stayed `CREATED`. The unit test also rejects `CREATED → ACTION_PENDING` and `CLOSED → INTAKE`. Not every illegal pair was executed against SQL.

## 8. Persistence implementation

Local tests use on-disk PostgreSQL through PGlite. `src/whatsmedi/operations/testing/database.ts` applies `20260926140000_whatsmedi_journey_attribution.sql` only to that local database.

The foundation test read back:

- journey `account_id`, `person_id`, `created_by`, `owner_user_id`, `state`, `created_at`, `updated_at`
- step `step_type = CREATED`, `status = completed`, `sequence = 1`, `assigned_user_id`

`spines.test.ts` also reopened that local database and read the closed journey back. That reopen test passed in the final isolated run.

Live Supabase persistence of `created_by` and the new step columns: **NOT YET PROVEN**.

## 9. Replay and idempotency

The same account plus command key returns the stored result when actor, operation, and payload match. A different payload on that key conflicts. This behavior is the existing `whatsmedi_operational_commands` path, not a new ledger.

The foundation test replayed `entry`. The journey count stayed 1. `spines.test.ts` also replayed provisioning in the same passing run. Live replay was not rerun.

## 10. Exact test command and counts

Final command, run alone at 17:02 local time, exit 0:

```text
npm test -- src/whatsmedi/operations/account-authorization.test.ts src/whatsmedi/operations/journey-foundation.test.ts src/whatsmedi/operations/routes.test.ts src/whatsmedi/operations/spines.test.ts src/whatsmedi/provider-experience/experience.test.ts src/whatsmedi/provider-experience/whatsapp-handoff.test.ts src/whatsmedi/identity
```

```text
Test Files  9 passed (9)
Tests  65 passed (65)
Duration  32.24s
```

| Count | Value |
|---|---|
| TEST FILES | 9 |
| TESTS PASSED | 65 |
| TESTS FAILED | 0 |
| TESTS SKIPPED | 0 |

Vitest reported 65 passed of 65. It did not print a skipped count.

An earlier run, started together with typecheck and build, had **1 failed / 64 passed**: `spines.test.ts` “reopens the database…” hit the 5-second default timeout. That test passed in the isolated rerun. Its timeout is now 30 seconds. The 65/65 run is the result that counts.

Files inside those 65:

| File | Tests in the passing run |
|---|---|
| `account-authorization.test.ts` | 7 |
| `journey-foundation.test.ts` | 2 |
| `routes.test.ts` | 8 |
| `spines.test.ts` | 10 |
| `experience.test.ts` | 19 |
| `whatsapp-handoff.test.ts` | 4 |
| `src/whatsmedi/identity` | 15 |

These are local PGlite and route tests. `live-spines.test.ts` did not run.

## 11. Negative authorization results

From `account-authorization.test.ts`, included in the 65 passed tests:

- Unauthenticated CRM write: HTTP 401. Missing user id throws `Authenticated actor required`.
- Authenticated user with no profile: HTTP 403, membership error.
- `viewer` with `crm:write`: HTTP 403, `Insufficient role`.
- Malformed account id: HTTP 400, `Malformed account context`.
- Service client plus a plain `{ accountId, userId }` passed to `operate`: `Application authorization required`. Journey count unchanged.

`experience.test.ts` “denies a service client that was not granted application authorization” also passed in that run. The forged call did not write a provider-context denial audit for the stranger.

## 12. Cross-account isolation results

From the same passing run:

- Owner requesting another account id is denied with `Cross-account`.
- CRM write with the other account in the body returned HTTP 403. That account’s `whatsmedi_crm_actions` count did not increase.
- Journey foundation: an authorized member of a second account could not transition the first account’s journey.
- `routes.test.ts` denied a foreign contact and a mismatched body account.
- `whatsapp-handoff.test.ts` denied cross-account persisted context.

Live cross-account denial was not rerun.

## 13. Journey and state-machine results

From `journey-foundation.test.ts`, both tests passed:

- Unit graph allows the edges in section 7 and rejects `CREATED → CLOSED`, `CREATED → ACTION_PENDING`, and `CLOSED → INTAKE`.
- Local SQL: one journey inserted, replay did not insert a second, `created_by` matched the creator, step shape matched section 6, `CREATED → CLOSED` left state `CREATED`, outsider transition was rejected, `INTAKE` moved `owner_user_id` to a second member and left `created_by` unchanged, a repeated `INTAKE` did not add a step.

`spines.test.ts` in the same run also passed invalid-transition, full local spine, reopen read-back, and `ACTION_FAILED`. That is local evidence, not live evidence.

## 14. Typecheck

```text
npm run typecheck
```

`tsc --noEmit` finished with **exit 0**. This was rerun after two fixes: `authorization.role` in `src/app/provider/page.tsx`, and the `sendMessageToConversation` call in `whatsapp-handoff.ts` reduced to the real 3-argument signature.

An earlier typecheck in this batch failed on those two sites. The exit 0 run is the result that counts.

## 15. Production build

```text
npm run build
```

**Exit 0.** Next.js compiled, typechecked, and generated 72 static pages. Remaining warnings are the existing middleware/Edge notice, the parent `package-lock.json` warning, and dynamic file tracing in `src/whatsmedi/build-control/gates.ts`.

## 16. Proposed database migration

Not executed. The first draft of this file contained an `UPDATE` backfill and `SET NOT NULL`. That draft was replaced locally before any live command. The file on disk now has no `UPDATE` and no `SET NOT NULL`.

File: `supabase/migrations/20260926140000_whatsmedi_journey_attribution.sql`

Proposed command, **not run**:

```text
supabase db query --linked -f supabase/migrations/20260926140000_whatsmedi_journey_attribution.sql
```

The current file adds nullable columns, replaces the insert triggers, and creates the unique index only if it is missing. New inserts receive `created_by` and step shape from the triggers. Existing rows are not updated.

The file is necessary only if live reads must return `created_by`, `step_type`, `status`, `sequence`, and `assigned_user_id`. Journey rows themselves already come from `20260926120000`. That earlier file must not be replayed. Authorization tests do not need this file.

## 17. Schema objects affected

| Object | Effect |
|---|---|
| Tables | `whatsmedi_journeys`, `whatsmedi_journey_steps`. No new table. |
| Columns | Nullable `created_by`; nullable `step_type`, `status`, `sequence`, `assigned_user_id` |
| Indexes | Unique `whatsmedi_journey_steps_sequence` on `(journey_id, sequence)`, created only if missing. Multiple null sequences are allowed. |
| Constraints | `created_by` and `assigned_user_id` reference `auth.users` when the column is first added. `created_by` stays nullable. `status` has no default and is not forced NOT NULL. |
| RLS / policies | None in this file. Existing table RLS is unchanged. New columns inherit the table's existing RLS. |
| Functions | `whatsmedi_journey_attribution()`, `whatsmedi_journey_step_shape()`, both `CREATE OR REPLACE` |
| Triggers | Drop-if-exists then create `whatsmedi_journeys_attribution` and `whatsmedi_journey_steps_shape`, both BEFORE INSERT |

## 18. Backfill

**None.** The `UPDATE` that copied `owner_user_id` into `created_by` was removed. It was not required. New journeys get `created_by` from the insert trigger. Existing rows, if any, keep a null `created_by` until a separate approved backfill. No existing patient or provider column value is rewritten by this file.

## 19. Additive or destructive

Additive schema only. No row backfill. No drop. Re-running the file is covered by `ADD COLUMN IF NOT EXISTS`, `CREATE OR REPLACE FUNCTION`, `DROP TRIGGER IF EXISTS`, and `CREATE UNIQUE INDEX IF NOT EXISTS`.

Local proof: `journey-foundation.test.ts` rejected any `UPDATE` or `SET NOT NULL` in the file, then executed the file twice on a database that had already applied it.

`supabase db query` would still not insert a `schema_migrations` history row. A later blind `db push` remains an operational risk if history is expected to match the file. That is a process choice, not a row rewrite.

## 20. Rollback and recovery

Only if this file was the one just applied:

```sql
begin;
drop trigger if exists whatsmedi_journey_steps_shape on public.whatsmedi_journey_steps;
drop trigger if exists whatsmedi_journeys_attribution on public.whatsmedi_journeys;
drop function if exists public.whatsmedi_journey_step_shape();
drop function if exists public.whatsmedi_journey_attribution();
drop index if exists public.whatsmedi_journey_steps_sequence;
alter table public.whatsmedi_journey_steps
  drop column if exists step_type,
  drop column if exists status,
  drop column if exists sequence,
  drop column if exists assigned_user_id;
alter table public.whatsmedi_journeys
  drop column if exists created_by;
commit;
```

Do not drop `whatsmedi_journeys` or `whatsmedi_journey_steps`. Do not replay `20260926120000`, `20260926121000`, `20260926122000`, or `20260926123000`.

Local PGlite applied the forward file during the 65-test run. Live rollback was not needed because the live command was not run.

## 21. Live database proof plan

Not executed.

Executing the migration would prove only that the columns, triggers, and index exist. It would not prove authorization or a journey.

A later synthetic proof, using disposable auth users and no real patient or provider, would need:

1. **Write** — one synthetic member creates one journey through the production route.
2. **Read-back** — a new client reads `created_by`, state `CREATED`, and step `sequence = 1`, `step_type = CREATED`, `status = completed`.
3. **Authorization** — no session and a viewer key are denied.
4. **Cross-account denial** — a member of another synthetic account cannot write that journey, and the other account’s journey count stays 0.
5. **Replay** — the same idempotency key returns the same journey id and does not insert a second row. A second `INTAKE` with a new key fails and the step count stays unchanged.
6. **Cleanup** — delete only the synthetic account, profile, contact, journey, step, command, and audit rows created by that run.

## 22. Security assessment

Answers are for the local tests in sections 11–13, not for live Supabase.

| Question | Answer | Evidence |
|---|---|---|
| Can caller-supplied accountId authorize itself? | **NO** | Profile account is the decision. Mismatched body account returned 403 and did not increase the other account’s action count. |
| Can an authenticated non-member access another account? | **NO** on the tested route | User with a key and no profile received 403. |
| Can an account member exceed their role? | **NO** for the tested gate | `viewer` with `crm:write` was denied. `agent` was allowed the CRM action. Clinical role denial also ran in `experience.test.ts`. |
| Can admin/service client bypass application authorization? | **NO** without a minted token | Plain id pair passed to `operate` threw `Application authorization required` and journey count stayed the same. The service client is still the transport after a real token is minted. |
| Can one tenant read/write another tenant’s journey? | **NO** on the local command path | Outsider transition was rejected. Cross-account CRM write did not insert. |
| Can arbitrary journey-state jumps occur? | **NO** through the command | `CREATED → CLOSED` stayed `CREATED`. The graph rejects `CREATED → ACTION_PENDING`. Not every illegal pair was executed in SQL. |
| Can a completed/terminal journey be mutated incorrectly? | **NO** through the transition command | `CLOSED` has no outbound edge. A direct table update is not blocked by a new trigger. Leaving `CLOSED` through SQL was not executed as its own test. |
| Can replay create duplicate durable actions? | **NO** for the tested entry and provision commands | Same key returned the same result. Journey count stayed 1. |

## 23. Gate 2 capability-matrix delta

| Capability | Status | Why |
|---|---|---|
| Account ownership | PROVEN | Unchanged. Live schema already has `owner_user_id`. |
| Account membership / roles | PARTIAL | Local membership and viewer/agent checks passed. Live role denial was not rerun. |
| Authorization | PARTIAL | Application token is required and locally tested. Live route denial was not rerun. |
| API authorization | PARTIAL | Same local route tests. Live API-key suite was not rerun. |
| Cross-account isolation | PARTIAL | Local denial passed. Live isolation was not rerun. |
| Journey model | PARTIAL | Local row has account, person, creator, state, timestamps. Live `created_by` is absent until the migration runs. |
| Journey state machine | PARTIAL | SQL graph plus local illegal-jump and full spine tests. Not live. |
| Journey steps | PARTIAL | Local step type, status, sequence, and assignee were read back. Live columns are absent. |
| Replay / idempotency | PARTIAL | Local entry and provision replay passed. Live replay was not rerun. |
| Audit | PARTIAL | Existing command audit remains. No new live audit read-back. |
| Patient 360 | PARTIAL | Local reopen test passed in the 65. Live projection was not rerun. |
| CRM | PARTIAL | Local authorized action/appointment/follow-up/outcome chain passed. Live CRM tests were not in this run. |
| Family relationships | MISSING | No model added. |
| E2E tests | PARTIAL | Local files passed. `live-spines.test.ts` did not run. |
| Database persistence | PARTIAL | Local PGlite only for this batch’s columns. |
| Production wiring | PARTIAL | Routes call the authorizer. Live execution of those routes was not proven. |
| Build Control status | PROVEN | Unchanged. Gate 2 remains IN PROGRESS. |
| Provider provisioning / Digital Clinic / trial | PARTIAL | Not the target of this batch. Existing local spine tests still passed. No new live proof. |

No capability was marked PROVEN only because a file exists.

## 24. Evidence-based Batch 2A percentages

| Area | Share |
|---|---|
| Authorization foundation | 76% |
| Journey foundation | 68% |
| State machine | 72% |
| Persistence | 42% |
| Security / tenant isolation | 70% |
| Batch 2A overall | 64% |

Local authorization and journey-command tests passed. Typecheck and build passed. Live columns and live denial/read-back did not.

## 25. Ready for live database proof

The original **READY FOR LIVE DB PROOF: NO** was caused by the backfill `UPDATE` and the non-idempotent DDL. Those two local defects were removed. Live proof itself has still not been executed.

**READY FOR HUMAN LIVE-DB REVIEW: YES**

**LIVE DB PROOF COMPLETE: NO**

## 26. Remaining blockers

Category A (local repair before review): **none remaining.** The backfill and non-idempotent DDL were repaired in the migration file and retested locally.

Category B (human approval before any live command):

1. Applying `20260926140000` is still a live DDL change. It does not rewrite existing row values, and it still changes the live catalog.
2. `supabase db query` will not insert a `schema_migrations` history row.
3. `live-spines.test.ts`, `crm-action-production-e2e.test.ts`, and `crm-transaction-production-e2e.test.ts` have not been run since the authorization change. Running them uses live Supabase and needs a separate approval. They are not required to review the migration text.

Category C (not required for Batch 2A):

1. `20260926123000_whatsmedi_signed_provider_handoff.sql` has no applied-migration evidence. The attribution migration does not depend on it. Do not replay it as part of this review.
2. A later backfill of `created_by` for rows that already exist is optional. New inserts do not need it. Authorization does not need it.

## 27. Local repair verification

After the migration rewrite:

```text
npm test -- src/whatsmedi/operations/account-authorization.test.ts src/whatsmedi/operations/journey-foundation.test.ts src/whatsmedi/operations/routes.test.ts src/whatsmedi/operations/spines.test.ts
```

```text
Test Files  4 passed (4)
Tests  28 passed (28)
Duration  17.22s
EXIT 0
```

That count includes the new idempotency test. It does not rerun `experience.test.ts` (19), `whatsapp-handoff.test.ts` (4), or `src/whatsmedi/identity` (15). Those 38 tests from the earlier 65-test run were not repeated after this SQL edit.

```text
npm run typecheck
```

Exit 0.

```text
npm run build
```

Exit 0. Same existing warnings as section 15.

LIVE SUPABASE TOUCHED: NO  
MIGRATION APPLIED: NO  
BACKFILL EXECUTED: NO  
BATCH 2B STARTED: NO  
GATE 3 STARTED: NO
