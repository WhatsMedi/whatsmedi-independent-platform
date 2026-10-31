# Gate 8 Golden Loop - 2026-10-06

CURRENT_PLATFORM_E2E=PASS_SUPPORTED_SYNTHETIC_CARE_COORDINATION_LOOP
FULL_REAL_WORLD_PHARMACY_LOOP=NOT_EXECUTED
GATE_8=OPEN

Evidence: gate8-golden-loop-20261006.json; runner scripts/gate8/golden-loop.mjs. Exact frozen source exported from 471c76f0161c5d0afc83811c7f1a61c59baac2e0 to release-candidates/gate8-loop-471c76f; 703 source/migration manifest blobs checked, allowing Windows CRLF only, before execution. Locked dependencies reused from the clean candidate. Existing local Supabase/Redis used; no Docker setup/reset/replay/restore. The separate source export can contain generated local Next artifacts; the immutable certified worktree was not changed.

## Executed Stages

| Stage | IMPLEMENTED | EXECUTED | PASS/FAIL | REAL/SYNTHETIC/MOCKED | Exact Execution Evidence |
|---|---|---|---|---|---|
| ENTRY | YES | YES | PASS | REAL_LOCAL | /login, separate certified-source dev server; production /login also read-only 200 |
| AUTH | YES | YES | PASS | REAL_LOCAL_AUTH, SYNTHETIC_USERS | REAL_LOGIN_COOKIE_A/B; browser form submission and real Supabase sessions |
| PERSON/PROFILE | YES | YES | PASS | REAL_DB, SYNTHETIC_ACTOR/SUBJECT | Profile/account Auth triggers; entry resolves distinct canonical synthetic request subject. Auth actor is not assumed to be the request subject |
| ACCOUNT/TENANT | YES | YES | PASS | REAL_LOCAL_AUTHORIZATION | TENANT_WORKSPACE_A/B; REAL_USER_JWT_ACCOUNT_RLS bidirectional own/foreign rows |
| PROVIDER | YES | YES | PASS | REAL_DB, SYNTHETIC_PROVIDER | /api/provider/provision and /api/provider/experience; generic care-coordination provider, not licensed pharmacy attestation |
| REQUEST | YES | YES | PASS | REAL_API, SYNTHETIC_CARE_REQUEST | /api/v1/crm/journeys entry, contact/person/conversation/journey persistence; exact-once replay |
| GOVERNED ACTION | YES_STAFF_OPERATION | YES | PASS | REAL_GUARDED_RPC, SYNTHETIC_APPOINTMENT | Three purpose consents; INTAKE -> NEED_IDENTIFIED -> SERVICE_SELECTED -> ACTION_PENDING. Not live autonomous agent/commerce or real appointment fulfilment |
| HANDOFF | YES | YES | PASS | REAL_LOCAL_BROWSER | Handoff creation, actual Open secure workspace click, /provider/appointments navigation; foreign/replay denied |
| AUDIT | YES | YES | PASS | REAL_LOCAL_PERSISTENCE | 29 audit rows and 13 health timeline rows read back, canonical account/actor attribution |
| OUTCOME | YES_STAFF_RECORDED | YES | PASS | SYNTHETIC_EVIDENCE, REAL_DB | ACTION_COMPLETED -> FOLLOW_UP_DUE -> FOLLOW_UP_COMPLETED -> OUTCOME_RECORDED -> CLOSED; persisted completed appointment/outcome. No real healthcare service delivered |
| FOLLOW-UP/NEXT ACTION | YES_MANUAL | YES | PASS | SYNTHETIC_PROVIDER_ACTION, REAL_DB | Follow-up record completed; /api/v1/crm/actions creates next review task. Not automated prescription refill or autonomous WhatsMedi Next |

BLOCKER for the complete real-world loop: no real pharmacy order, pharmacist release approval, stock/quote/customer acceptance, payment, dispatch/delivery evidence. None was mocked into a REAL claim.

## Source Path

Browser login -> profiles/accounts -> operations/auth.ts requireOperator -> account-authorization.ts authorizeAccountAccess -> /api/v1/crm/journeys -> operations/service.ts operate -> whatsmedi_operate wrapper -> whatsmedi_operate_transaction -> same-account consent/journey/service constraints -> appointment/health event/command/audit -> provider-experience/service.ts handoff -> provider/handoff/page.tsx -> same-owner one-use token -> follow-up/outcome -> patient360 read-back / next CRM action.

Key schema source: supabase/migrations/20260926120000_whatsmedi_operational_spines.sql (entry/consent/transitions/audit), 20260926121000_whatsmedi_one_value_foundation.sql (role/value/handoff), 20260926122000_whatsmedi_crm_authorized_transactions.sql (next CRM action), 20260926140000_whatsmedi_journey_attribution.sql, 20261006120000_whatsmedi_b2b_table_privileges.sql (foreign service guard). API/SQL actor account is canonical, never trusted from request-body accountId.

The canonical Person -> Identity -> Consent -> CRM/Health Orbit parts are persisted. MedCareGPT governance was separately tested at unit level, not invoked as an autonomous production agent in this loop. CareNetwork slot/marketplace reservation RPCs exist, but were not substituted for medicine-order/fulfilment capability or newly certified end-to-end in this batch.

## Proof Counts and Limitations

TARGETED_INTEGRATION_CHECKS=33_PASS
TARGETED_UNIT_REGRESSION=16_PASS_IN_2_FILES
COMPLETED_SYNTHETIC_CARE_LOOPS=1
VERIFIED_COMPLETED_REAL_WORLD_LOOPS=0
FOUNDER_INTERVENTIONS_PER_COMPLETED_REAL_LOOP=UNMEASURED_DENOMINATOR_ZERO
OUTBOUND_TRANSPORT=MOCKED_NOT_SENT
PRODUCTION_WRITES=0
REAL_TRANSACTIONS=0
REAL_PATIENT_DATA_CREATED=0

No pharmacy product/medicine/financial values invented. Local synthetic users/records are retained only in the isolated stack; no production fixtures. A/B authenticated PostgREST accounts test is database RLS evidence, not service-role proof; clinical operational tables remain server-mediated ACL boundaries, not claimed as direct user-facing RLS access. Existing Gate 7 production schema/RLS parity retained without reopening it.

## Harness Failure Accounting

Two initial production-mode standalone launches returned local login 500 before any fixtures. The loopback HTTP environment is incompatible with the HTTPS-only production runtime validator, and public values are build-inlined; full independent root cause of every 500 was not claimed from suppressed logs. Switched to the already-established local-dev mechanism on a separate exact source export, without weakening runtime validation or changing application code. Preserved gate8-startup-harness-failure-20261006.json. Initial cleanup misclassified a signal-terminated process as unconfirmed because exitCode stays null; final cleanup checks signalCode and terminates the owned local process tree. Final harness exited 0. No failed functional assertion was disabled or rewritten to PASS.
