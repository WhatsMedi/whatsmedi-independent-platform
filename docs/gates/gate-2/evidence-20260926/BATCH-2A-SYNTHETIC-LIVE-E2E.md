# Gate 2 Batch 2A — synthetic live E2E

Recommendation A was followed. Migration history was not changed. No historical migration was replayed or applied. No schema, RLS, policy, function, or trigger was altered. No backfill ran. No real patient or provider record was modified. No WhatsApp message was sent.

The one-off runner was `npx vitest run src/whatsmedi/operations/batch2a-synthetic-live-e2e.test.ts`. It passed 1 test in 16.57s. The runner was removed from `src/` after the run so a later full suite cannot repeat live writes. Machine-readable results are in `batch2a-synthetic-live-e2e.json`.

## Identifiers printed before any write

The runner logged these values before `createUser`:

- Prefix: `gate2-b2a-synth-20260926`
- Emails: `gate2-b2a-synth-20260926-owner@example.invalid`, `gate2-b2a-synth-20260926-viewer@example.invalid`, `gate2-b2a-synth-20260926-nonmember@example.invalid`, `gate2-b2a-synth-20260926-tenantb@example.invalid`
- Phones: `910261209001` (synthetic owner), `910261209002` (synthetic patient)
- Command keys: `gate2-b2a-synth-20260926-<operation>`

Preflight, still before writes: `whatsmedi_journeys.created_by` is absent, `whatsmedi_require_operator` returns `42501` for unknown ids, and `whatsmedi_claim_provider_inbound` is `PGRST202`. Journey count before writes: 0.

## Generated ids

| Record | Id |
| --- | --- |
| Owner user | `2ad7e643-2eae-44ba-9275-d668c35a3979` |
| Viewer user | `d755c908-26c1-4fee-a8be-fc31816a814f` |
| Non-member user | `65019242-5965-45a0-b050-032b7a74f155` |
| Tenant B owner | `c93e3652-b023-40bd-b745-082f2df822e8` |
| Account A | `d4671f79-f85f-4026-ac48-b34c442b5a88` |
| Account B | `19c847dd-2573-4d56-9312-05b3af45f694` |
| Journey | `eb3176ce-48b3-4cdc-b9e3-487f57422929` |
| Person | `5bff4fbb-9395-4c51-b026-dc65f1953042` |
| Contact | `d0e701b1-de91-41cc-9797-4f79c1f78d9b` |
| Conversation | `9785b21f-baf0-4b85-95aa-29424e1bdf8b` |
| Service | `08e73ca5-499d-439b-9b60-676b9fb04ac0` |
| Synthetic provider row | `c6a1dac7-9a01-479c-b998-1016b4481a09` |
| Synthetic clinic | `423ce7ba-f947-4969-adc7-7ebe9b9302a3` |
| CREATED step | `3b08d749-70e0-476b-affe-20f80cecd47d` |
| Need | `3817fb4b-9c10-498f-bdaf-fec82093393c` |

Passwords were not recorded.

## Chain

Application code used: `authorizeAccountAccess`, `checkBodyAccount`, `operate`, `patient360`. The service-role client was transport after that decision.

Owner signup created an `owner` profile on account A. Viewer and non-member automatic accounts were deleted, and the viewer profile was inserted on account A with role `viewer`. Tenant B remained a separate owner account.

Journey entry created the journey and the `CREATED` step. Consent was recorded for `care_coordination`, `appointment_booking`, and `follow_up`. `CREATED → CLOSED` was rejected with `22023` and the row stayed `CREATED`. `CREATED → INTAKE` succeeded. The same idempotency key returned the same result and left one `INTAKE` step and one command. The chain then reached `CLOSED` through the legal states. `CLOSED → INTAKE` was rejected with `22023` and the step count stayed 10.

A second client read the journey by id. `account_id` is account A. `owner_user_id` is the synthetic owner. `state` is `CLOSED`. `created_at` is `2026-09-26T12:11:33.022764+00:00`. `updated_at` is `2026-09-26T12:11:35.145233+00:00`. Person, contact, conversation, and service ids match the entry and service results. The need row `created_by` is the same owner. Nineteen audit rows use the `gate2-b2a-synth-20260926-` correlation prefix, including `gate2.entry` and `gate2.transition`.

The live journey table has no `created_by` column. Actor attribution for the journey is `owner_user_id` plus command `actor_id`. Need attribution uses `whatsmedi_needs.created_by`.

## Denials

| Proof | Result |
| --- | --- |
| Unauthenticated | `Authenticated actor required` (401) |
| Non-member | `Account membership required` (403) |
| Cross-account requested id | `Cross-account access denied` (403) |
| Viewer below `agent` | `Insufficient role` (403) |
| Body `accountId` of tenant B while the token is account A | `Cross-account access denied` (403) |
| Untokened `{accountId,userId,role}` passed to `operate` | `Application authorization required` (`42501`). Account A journey count stayed 0. |
| Tenant B `patient360` of account A's person | `Active purpose consent required` (`42501`) |
| Tenant B transition of account A's journey | `Active Digital Clinic entitlement required` (`42501`) |
| Anonymous select of the journey id | `permission denied for table whatsmedi_journeys` (`42501`) |
| Account A journey after those denials | still `CLOSED` |

## Cleanup

Deletes were limited to account A and account B, the accounts this run created, and the four auth users this run created. Cleanup errors: none. Read-back of the journey id and both account ids returned no rows.

A later catalog count found `whatsmedi_journeys` = 0, those two account ids = 0, and auth users with the synthetic email prefix = 0.

## Local verification

```
npx vitest run src/whatsmedi/operations/account-authorization.test.ts src/whatsmedi/operations/journey-foundation.test.ts src/whatsmedi/operations/routes.test.ts src/whatsmedi/operations/spines.test.ts
```

4 files, 28 passed, 0 failed, 0 skipped.

`npm run typecheck` exit 0.

`npm run build` exit 0. Existing warnings only.

## Remaining Batch 2A blockers

- `whatsmedi_claim_provider_inbound` is not installed. The signed inbound handoff was not part of this proof and cannot succeed on the live database.
- `20260926140000` is not applied. Journey `created_by` and the step-shape columns are absent. Current `operate` inserts do not require them.
- `schema_migrations` still does not list `20260926120000`, `20260926121000`, or `20260926122000`. That was the accepted decision. `supabase db push` remains unsafe.

LIVE E2E: PASS
SYNTHETIC DATA ONLY: YES
AUTHENTICATED MEMBER: PASS
UNAUTHENTICATED DENIAL: PASS
NON-MEMBER DENIAL: PASS
CROSS-ACCOUNT DENIAL: PASS
INSUFFICIENT-ROLE DENIAL: PASS
CALLER accountId SELF-AUTHORIZATION DENIED: PASS
ADMIN/SERVICE BYPASS DENIED: PASS
JOURNEY CREATE: PASS
JOURNEY STEP: PASS
VALID TRANSITION: PASS
INVALID TRANSITION DENIAL: PASS
TERMINAL PROTECTION: PASS
DURABLE READ-BACK: PASS
ACTOR ATTRIBUTION: PASS
ACCOUNT ATTRIBUTION: PASS
REPLAY/IDEMPOTENCY: PASS
TENANT ISOLATION: PASS
CLEANUP: PASS
TARGETED TEST FILES: account-authorization.test.ts, journey-foundation.test.ts, routes.test.ts, spines.test.ts
TESTS PASSED: 28
TESTS FAILED: 0
TESTS SKIPPED: 0
TYPECHECK: PASS
PRODUCTION BUILD: PASS
SCHEMA MODIFIED: NO
MIGRATION HISTORY MODIFIED: NO
MIGRATION APPLIED: NO
BACKFILL EXECUTED: NO
REAL PATIENT DATA USED: NO
REAL PROVIDER TRANSACTION: NO
REAL WHATSAPP MESSAGE: NO
BATCH 2A STATUS: PROVEN
READY TO PROCEED TO BATCH 2B: NO
