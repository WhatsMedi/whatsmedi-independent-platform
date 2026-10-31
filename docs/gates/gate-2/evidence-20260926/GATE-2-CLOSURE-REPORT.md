# Gate 2 closure report — 2026-09-26

Tree: `C:\Users\pc\WhatsMedi\wacrm`. No commit. No live schema change. Gate 1 closure files were not modified. Gate 3 was not started.

Decision: the operational Gate 2 contract in this batch is satisfied. The Control Room still hardcodes Gate 2 as `IN PROGRESS` in `src/whatsmedi/build-control/gates.ts`, and `gates.test.ts` asserts that text. This batch did not change that badge.

## Batch certification

| Batch | Status | Evidence |
| --- | --- | --- |
| 2A | CERTIFIED | `BATCH-2A-REPORT.md`, `BATCH-2A-SYNTHETIC-LIVE-E2E.md`; authorization and journey tests passed again in the full suite |
| 2B | CERTIFIED | `BATCH-2B-PATIENT-SPINE.md`; `batch2b-outcome-readback.test.ts` passed in the full suite |
| 2C | CERTIFIED | `BATCH-2C-PROVIDER-ACTIVATION.md`; `batch2c-provider-activation.test.ts` passed in the full suite |
| 2D | CERTIFIED | `BATCH-2D-REPORT.md`; integrated live loop and full suite |

## Why the operational contract is met

One synthetic live run, prefix `gate2-b2d-muigoizy391`, signed up a verified provider, resolved the WhatsMedi One workspace, then carried a patient from entry through consent, need, that provider’s service, a pending appointment, staff-recorded completion, queued communication, follow-up, outcome, and close. A separate Node process read the journey, service, provider, appointment, outcome, digital clinic, steps, and audit back from PostgREST before cleanup. Replay did not create a second provider, person, or outcome. Authorization denials and the closed-state rejection are in `batch2d-integration.json`. Appointment metadata keeps `externalConfirmation: false`.

The full Vitest run then passed 159 files and 1320 tests with 0 failures and 0 skips. `npm run typecheck` and `npm run build` exited 0.

## 36-capability matrix

Counts: PROVEN 29, PARTIAL 5, BROKEN 0, MISSING 2, UNKNOWN 0. Proven share of the 36 is 29/36, about 81%. That is not a claim that every partial limitation is finished.

| # | Capability | Status | Boundary |
| --- | --- | --- | --- |
| 01 | Entry | PROVEN | Live `entry` in Batch 2D |
| 02 | Person | PARTIAL | Live resolve and same-command replay; no general person search/update product |
| 03 | Identity | PROVEN | Gate 1 identity plus live provider and patient association |
| 04 | Consent | PROVEN | Missing consent denied; three purpose grants required before the journey moved |
| 05 | Family/caregiver | MISSING | Not in this gate; Gate 3 scope |
| 06 | CRM | PROVEN | Live CRM action on intake; CRM route tests in the full suite |
| 07 | Patient 360 | PROVEN | Batch 2B live projection; that test passed again in the full suite |
| 08 | Conversation | PARTIAL | Journey stores a canonical conversation; no live Meta delivery |
| 09 | Need/request | PROVEN | Live `NEED_IDENTIFIED` |
| 10 | Journey definition | PROVEN | Canonical `care_request` definition used by the spine |
| 11 | Journey instance | PROVEN | Account, person, owner, service linked on read-back |
| 12 | Journey stage | PARTIAL | Explicit journey states proven; sales pipeline is not that state machine |
| 13 | Journey step | PROVEN | 10 steps; terminal rejection wrote none |
| 14 | Task | PROVEN | CRM action completed with the outcome |
| 15 | Domain event | PROVEN | Health events in Batch 2B; audit row in Batch 2D |
| 16 | Journey transition | PROVEN | Illegal jump and closed-state mutation denied |
| 17 | Provider | PROVEN | Live provider row; `professional_verification` remains `not_verified` |
| 18 | Service | PROVEN | Unknown service denied; the account’s service selected |
| 19 | Appointment | PROVEN | Pending booking, then staff-recorded `completed` |
| 20 | Confirmation/state | PROVEN | Operational status only; `externalConfirmation` is false |
| 21 | Communication | PARTIAL | Live row stayed `queued` with no message id; delivery is not claimed |
| 22 | Reminder | MISSING | No automated reminder |
| 23 | Follow-up | PROVEN | Scheduled then completed with evidence |
| 24 | Outcome | PROVEN | One `recorded` row; replay returned the same id |
| 25 | Timeline | PROVEN | Batch 2B timeline read-back; Batch 2D step history |
| 26 | Audit | PROVEN | Outcome audit correlation read back |
| 27 | Provider signup | PARTIAL | Live signup and channel attribution; real SMS/OTP delivery was not used |
| 28 | Organisation | PROVEN | One organisation on the provider account |
| 29 | Clinic | PROVEN | One clinic linked to that organisation |
| 30 | Digital Clinic | PROVEN | One active digital clinic |
| 31 | CRM activation | PROVEN | Workspace `crm: true` |
| 32 | CareDesk activation | PROVEN | Workspace `caredesk: true` on the same WhatsMedi One context |
| 33 | Trial entitlement | PROVEN | 15-day active `digital_clinic` trial; replay did not add another |
| 34 | Full E2E | PROVEN | Batch 2D integrated live loop |
| 35 | Durable read-back | PROVEN | Separate Node/PostgREST process |
| 36 | Regression | PROVEN | 159 files, 1320 tests, 0 failed, 0 skipped |

## Closure-critical blockers

None for the patient spine, provider spine, their integration, tenant denial, replay, durable read-back, typecheck, or production build.

Recorded limitations that do not reopen those spines: real OTP/SMS delivery, real WhatsApp delivery, external provider booking, professional credential verification, family relationships, and automated reminders.

## Control Room

`getBuildGates` still returns Gate 2 `IN PROGRESS` with the sentence that live E2E is not proven. `gates.test.ts` expects `NOT PROVEN` and `accounts.owner_id` in that detail. Updating the badge is a separate Control Room change and was not done here, so the in-app badge does not yet match this report.
