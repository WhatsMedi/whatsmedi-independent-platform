# Gate 2 Batch 2B — patient spine certification

Date: 2026-09-26. Tree: `C:\Users\pc\WhatsMedi\wacrm`. No commit. No migration applied. No schema change. Gate 3 was not started. Gate 1 evidence was not modified.

Synthetic Auth users and rows only. Prefix `gate2-b2b-synth-20260926b`. Phones `910261209021` and `910261209022`. Emails `*@example.invalid`. Communication stayed `queued` with `message_id` null. No WhatsApp send. No provider transaction. Outcome metadata `externalConfirmation` is false.

## Prior Vitest process

PID 18104 (`vitest.mjs` from this repo) has been alive since 17:55:59 local. It was idle (CPU delta 0 over several seconds, no TCP sockets) after `batch2b-outcome-readback.json` had already been written. It was not killed. Its command line is truncated by Windows to `vitest ...`, so the original arguments could not be recovered. It did not print a reporter summary.

An earlier same-process evidence file for prefix `gate2-b2b-synth-20260926` recorded outcome `0cd9a548-ccc9-419b-8440-2a60ca914b25` and cleanup `outcomeRemains: []`. A separate PostgREST process at 13:19:26Z read that id and got count 0. That row is not still stored. Preserved as `batch2b-prior-outcome-absent.json`.

## Commands and results

Live spine, including a child Node process that read the outcome before cleanup:

```
npx vitest run src/whatsmedi/operations/batch2b-outcome-readback.test.ts --reporter=verbose
```

Started 18:57:57 local. Exit 0. Log: `batch2b-vitest.log`.

```
Test Files  1 passed (1)
     Tests  1 passed (1)
  Duration  15.81s
```

Two earlier runs of that file failed in about 200ms with `A user with this email address has already been registered` (prefixes `20260926` and `20260926b`) while PID 18104 was still alive. A direct admin create of the `20260926b` owner email then succeeded and was cleaned up. The 18:57:57 run is the certification run.

Affected Batch 2A / Gate 2 regression, not a second live patient E2E:

```
npx vitest run src/whatsmedi/operations/account-authorization.test.ts src/whatsmedi/operations/journey-foundation.test.ts src/whatsmedi/operations/routes.test.ts src/whatsmedi/operations/spines.test.ts src/whatsmedi/provider-experience/experience.test.ts src/whatsmedi/provider-experience/whatsapp-handoff.test.ts src/whatsmedi/identity --reporter=verbose
```

Started 18:59:11 local. Exit 0. Log: `batch2b-regression.log`.

```
Test Files  9 passed (9)
     Tests  66 passed (66)
  Duration  25.29s
```

Combined successful certification runs: 10 files, 67 tests passed, 0 failed, 0 skipped.

```
npm run typecheck
```

Exit 0 after a test-only optional-chain fix on `audit.data`. Log: `batch2b-typecheck.log`. The first typecheck in this session failed on `audit.data` possibly null at the audit assertion; that assertion already passed at runtime. The fix does not change the passing comparison.

```
npm run build
```

Exit 0. Next.js 16.3.5 compiled, TypeScript finished, 72/72 static pages. Existing warnings only: package-lock outside the repo, middleware/Edge deprecation, dynamic filesystem tracing in `src/whatsmedi/build-control/gates.ts`. Log: `batch2b-build.log`.

## Durable outcome read-back

While journey `d6ca2f82-d0df-43c4-b7fe-c40af7505fb0` was `OUTCOME_RECORDED`, the test spawned a separate `node` process:

```
node docs/gates/gate-2/evidence-20260926/batch2b-independent-readback.mjs docs/gates/gate-2/evidence-20260926/batch2b-outcome-handoff.json
```

`batch2b-independent-readback.json` at 13:28:04Z, host `tyaittqixrzufrqbppqb.supabase.co`, `pass: true`:

| Check | Result |
| --- | --- |
| Row | `d27ccf51-dce8-4217-a934-0f174ce84c57` count 1 |
| Person | `a8a9fb0b-7e5a-46d7-b937-8e114861b516` |
| Journey | `d6ca2f82-d0df-43c4-b7fe-c40af7505fb0` |
| Account | `0e4ad868-2b7e-4c11-9541-e4dda2110a19` |
| Actor | metadata `actorId` `9d575c1a-b254-4820-950d-ce162059a6a8` |
| Status | `recorded` |
| Journey state | `OUTCOME_RECORDED` |
| Links | appointment `07512114-53a6-4303-9432-b59fd0adfcc5`, follow-up `77646f85-ffd4-4868-8fd1-2924ddc7063a` |
| Anon read | HTTP 401, `42501` permission denied |

After the test cleanup, a second process read the same id: HTTP 200, count 0. `batch2b-post-cleanup-read.json`. The test recorded `cleanup.errors: []` and `outcomeRemains: []`.

## Continuous patient spine

One live `operate` sequence in `batch2b-outcome-readback.test.ts`. Every assertion in `batch2b-outcome-readback.json` is `pass: true`, `result: PASS`.

| Stage | Evidence |
| --- | --- |
| Patient entry / person | `entry` then person `a8a9fb0b-7e5a-46d7-b937-8e114861b516` |
| Identity | entry payload phone `910261209022`; person linked on the outcome row |
| Consent | 3 `whatsmedi_consent_evidence` rows, `captured_by` owner, operation `grant` |
| CRM | 1 `whatsmedi_crm_actions` row, `owner_user_id` owner |
| Patient 360 | `patient360` returned the outcome and 13 timeline events |
| Need / request | transition `NEED_IDENTIFIED` |
| Journey | journey `d6ca2f82-d0df-43c4-b7fe-c40af7505fb0` |
| Journey state / step | ordered transitions through `OUTCOME_RECORDED`, then `CLOSED`; 10 steps |
| Provider / service | `provision` and `service` before `SERVICE_SELECTED` |
| Appointment / action | appointment `07512114-53a6-4303-9432-b59fd0adfcc5` |
| Status / confirmation | appointment status `completed`; outcome `externalConfirmation: false` |
| Communication | status `queued`, `message_id` null |
| Follow-up | follow-up `77646f85-ffd4-4868-8fd1-2924ddc7063a`, status `completed`, owner attributed |
| Outcome | one `whatsmedi_outcomes` row, status `recorded` |
| Journey state transition | state `OUTCOME_RECORDED`, then `CLOSED` |
| Timeline / audit | 13 `whatsmedi_health_events`, `recorded_by` owner; audit action `gate2.transition` correlation `gate2-b2b-synth-20260926b-outcome` points at the outcome and journey |

## Authorization and tenant isolation

Live denials in the same JSON:

- authenticated member: role `owner`
- unauthenticated: `Authenticated actor required`
- non-member: `Account membership required`
- cross-account: `Cross-account access denied`
- insufficient role (viewer vs `agent`): `Insufficient role`
- caller-supplied account id: `Cross-account access denied` (`forbidden`)
- service/admin client without `AccountAuthorization`: `Application authorization required` (`42501`)
- tenant patient 360: `Active purpose consent required` (`42501`)
- anon outcome select: `42501`

Local `account-authorization.test.ts` also passed malformed/missing account context. That case was not repeated on the live project in this run.

## Journey safety

- Invalid `CREATED -> CLOSED`: `Invalid journey transition` (`22023`)
- Outcome command replay returned the same result and one row
- `CLOSED` then `INTAKE` rejected with `22023`
- Step count stayed `10->10` after the rejected terminal transition
- Actor and timestamps are on the outcome row
- Patient 360 timeline length 13

Local `journey-foundation.test.ts` and `spines.test.ts` passed the same edges, replay, and cross-account denial on PGlite.

## Safety

| Item | Result |
| --- | --- |
| Live database schema changed | NO |
| Migrations applied | NO |
| Migration history changed | NO |
| Real WhatsApp sent | NO |
| Real provider transaction | NO |
| Commit / push | NO |

## Blockers

None that prevent this certification. PID 18104 is still an idle Vitest process from 17:55 and was not killed.
