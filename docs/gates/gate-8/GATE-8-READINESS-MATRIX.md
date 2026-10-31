# Gate 8 Pilot Readiness - 2026-10-06

GATE_7=CLOSED_WITH_ACCEPTED_BACKUP_WAIVER
GATE_8=OPEN
FIRST_REAL_PHARMACY_PILOT_READY=NO

Scope: certified commit 471c76f0161c5d0afc83811c7f1a61c59baac2e0, deployment 335b3996-01d5-4dce-88b1-d3c1468ca4f2. Only a targeted Gate 8 care-coordination loop and pharmacy first-order mapping; no repository-wide audit, new product subsystem or Gate 7 recertification. Evidence: gate8-golden-loop-20261006.json and gate8-targeted-regression-20261006.json.

## G8.1 Readiness

| Area | Classification | Evidence / Limit |
|---|---|---|
| Production reachability/authentication surface | READY | Fresh Gate 8 unauthenticated GET /login and /api/health both 200; established Gate 7 owner/login proof retained |
| Real authentication/session/profile/account | READY | New synthetic A/B users authenticate through real local browser login and cookies; profiles/accounts resolve independently |
| Provider workspace | READY | Real local provision/context API and authenticated workspace navigation; generic DOCTOR care-coordination proof, not a pharmacy order screen |
| Tenant authorization / RLS | READY | A/B foreign journey/person denials with no payload; real authenticated-user JWT accounts PostgREST 1 own / 0 foreign rows both directions; Gate 7 production RLS parity retained |
| Generic roles | READY | Local viewer mutation denied; existing action consent/confirmation/high-risk human-review tests pass |
| Pharmacist-specific authority | BLOCKED | PHARMACY classification is not an independently verified pharmacist. Existing pharmacy_staff permission seed grants workspace/operations read only; no medicine-release verification boundary proved |
| Governed care-request actions | READY | Cookie-authenticated journey RPC creates request/pending appointment, enforces consent/transitions/idempotency and persists records |
| Live MedCareGPT-to-commerce chain | PARTIAL | Targeted executor unit tests pass; Golden Loop uses staff-authored governed operation API, not a live agent/pharmacy transaction or autonomous Next recommendation |
| Handoff | READY | Browser one-use authenticated handoff navigates; foreign/replayed tokens denied; not delivery proof |
| Durable audit/timeline | READY | 29 local audit entries, 13 local timeline entries; correct canonical account/actor; outcome/follow-up read-back |
| Care request/outcome UI | PARTIAL | Journeys/actions API executes; certified provider/patients page is an empty-state shell, not an implemented request/consent/result form. No UI redesign performed |
| Pharmacy order lifecycle | BLOCKED | Composer explicitly unavailable: prescription orders, inventory, fulfilment, payments; see Pharmacy Pilot document |
| Failure/recovery | PARTIAL | Ten valuable denial/replay/role/malformed checks executed; payment/fulfilment/audit outage recovery not exercised as live integrations |
| Production-target safety | READY | Shared production guard invoked before fixtures; loopback API/database enforced; browser external requests blocked; no production fixtures |
| Pilot configuration / geography | PARTIAL | Generic provider/service configuration exists. Greater Noida West pharmacy, qualified reviewer, operational agreement and controlled users not attested; no production records inspected |
| Pilot control room | PARTIAL | Existing commands/audit/timestamps derive several metrics; loop-wide entry/auth/intervention and external fulfilment correlation missing |
| Production backup | PARTIAL_ACCEPTED_RISK | Recoverability remains UNPROVEN; accepted Gate 7 waiver retained, not a new discovery or backup PASS |
| Paid/live external integrations in this batch | NOT_REQUIRED | No order/payment/message executed; external dependencies must be approved before first real order |

## G8.4 High-Value Failure Matrix

| Failure | Classification | Executable Evidence / Boundary |
|---|---|---|
| Unauthenticated user | FAIL_CLOSED | Local /api/provider/experience 401 |
| Wrong tenant | FAIL_CLOSED | Both foreign journey/person attempts 403, error-only response; user-JWT accounts RLS zero foreign rows |
| Insufficient role | FAIL_CLOSED | Viewer entry attempt 403 |
| Invalid/missing request/key | FAIL_CLOSED | Malformed body and missing Idempotency-Key 400 |
| Missing consent / invalid transition | FAIL_CLOSED | Transition without consent 403; skipping to outcome 400 |
| Unavailable service | FAIL_CLOSED | Nonexistent service selection 400, then valid selection succeeds |
| Duplicate/replayed action | RECOVERABLE | Entry replay returns same result; exactly one journey; executor account-scoped replay/concurrency tests pass |
| Foreign/replayed handoff | FAIL_CLOSED | 403; correct one-use browser handoff succeeds |
| External dependency unavailable | MANUAL_INTERVENTION | action-execution.ts executeHandler catches dependency exceptions and returns failed; code evidence only, no live outage injected. External unknown state must be reconciled before retry |
| Payment uncertainty | BLOCKING_DEFECT | No implemented pharmacy payment lifecycle; not live-tested; manual payment evidence/uncertain state required for bounded first order |
| Fulfilment uncertainty | MANUAL_INTERVENTION | Generic failed/cancelled states exist, but pharmacy fulfilment absent; do not infer delivery from appointment completion |
| Audit persistence unavailable | MANUAL_INTERVENTION | Successful journey audit is in the same SQL transaction: insertion failure aborts command (code evidence, not injected). operations/service.ts denial audit is best-effort with error-code logging; not a complete durable failed-loop metric |
| User abandons flow | MANUAL_INTERVENTION | Journey state/time and handoff expiry can identify unfinished work; no executed automatic abandonment/re-entry recovery or refill engine |

## G8.5 Smallest Pilot Instrumentation

| Metric | Current Support | Minimum Missing Link |
|---|---|---|
| ENTRY_COUNT | MISSING | Count privacy-safe pilot entry events; request creation is not all entries |
| AUTH_SUCCESS | PARTIAL | Local Auth/session proved; production aggregate login counter not queried/instrumented here |
| REQUEST_CREATED | READY_DERIVABLE | Journey/entry command with canonical account and time |
| ACTION_CREATED | READY_DERIVABLE | Appointment/CRM action/command; distinguish pending from fulfilled |
| HANDOFF_CREATED | READY_DERIVABLE | Handoff table/audit events; scoped aggregate, no token disclosure |
| HANDOFF_COMPLETED | READY_DERIVABLE | used_at / allowed handoff_use; needs pilot journey/order link |
| FULFILMENT_COMPLETED | MISSING_PHARMACY | Attributed external proof, not a generic completed flag |
| FAILED_LOOP / FAILURE_REASON | PARTIAL | SQL denials/failed states/logs; pre-auth/malformed errors and best-effort audit gaps need per-attempt correlation |
| TIME_TO_COMPLETE | PARTIAL | Journey created_at to terminal update for care loop; whole pharmacy loop not yet modelled |
| FOUNDER_INTERVENTION | MISSING | Explicit intervention event: role/category, reason, duration, loop ID; do not infer founder identity from owner role |
| REPEAT_USER | PARTIAL | Scoped canonical person/account permits derivation; verified pharmacy repeat-order ledger absent |

Bounded instrumentation proposal only: reuse existing audit metadata/events with pilot_id, loop_id (journey/order), canonical account/actor, stage, timestamp, attempt/idempotency key, outcome, sanitized failure code and intervention category/duration. Propagate loop_id into handoff and pharmacy receipt evidence. Do not log prescription contents, patient identifiers, passwords/tokens or financial secrets. Add one small authorized aggregate report/export, not a new analytics platform. No instrumentation was deployed or application/schema changed.

## Final Verification

33 targeted real-local check groups PASS. Two selected existing suites, 16 tests PASS, zero test failures. Two initial standalone startup harness attempts failed before fixtures; final local-dev export flow passed without an application fix. Those failures are preserved, not included in the passing assertion count. Typecheck/build NOT_RERUN: Gate 7 PASS retained because certified application source was unchanged. Production writes 0; real orders/payments/patient data/messages 0. Frozen release remains clean. Gate 8 OPEN.
