# Gate 8 Pilot -> Fix -> Scale - 2026-10-06

GATE_7=CLOSED
GATE_8=OPEN
FIRST_REAL_PHARMACY_PILOT_READY=NO

North star: VERIFIED_COMPLETED_REAL_WORLD_LOOPS. Supporting metric: FOUNDER_INTERVENTIONS_PER_COMPLETED_LOOP, direction toward zero. Current measured real-world loops: 0. Current founder interventions per real loop: UNMEASURED (zero denominator), not zero. One synthetic care-coordination loop is not a paid/fulfilled pharmacy order or commercial traction.

## This Batch

Certified source 471c76f0161c5d0afc83811c7f1a61c59baac2e0 retained unchanged. Production deployment 335b3996-01d5-4dce-88b1-d3c1468ca4f2 retained. Targeted proof: 33 local real Auth/browser/API/PostgREST check groups, 16 selected governance/handoff tests in two files, zero final assertion failures. Two initial standalone local-startup harness failures were recorded before fixtures; switched to the existing local-dev pattern on a separate verified source export, not an application fix. Full Gate 7 suite, migration replay, Docker setup, typecheck/build and production parity were not repeated. Their established PASS remains valid for unchanged source.

Production operations: only two unauthenticated GETs (/login and /api/health), both 200. Production writes/deployments/config/billing changes: 0. Real orders/payments/patient data/messages: 0. No backups or destructive operations. Known backup recoverability UNPROVEN and accepted waiver retained; not relabelled PASS or reopened as a new discovery. Application code and schema were not changed. Only local proof scripts/evidence/docs and isolated synthetic fixtures were added.

## G8.7 Stage Ownership

| Golden Loop Stage | Responsibility in Controlled Operation | Founder Dependence / Minimum Reduction |
|---|---|---|
| ENTRY | SEEKER_ACTION / PROVIDER_ACTION | Working intake required for pharmacy; avoid founder API entry |
| AUTH | AUTOMATED + SEEKER_ACTION | Existing login/session; escalation only for real access failures |
| PERSON/PROFILE | AUTOMATED identity + PROVIDER_ACTION when ambiguity | Existing canonical resolution; human review must not invent identity |
| ACCOUNT/TENANT | AUTOMATED | Existing guard/RLS; no founder bypass |
| PROVIDER | PROVIDER_ACTION + MANUAL_BACKOFFICE verification | Owner provision works; attest pharmacist qualification/participation, not founder role substitution |
| REQUEST | PROVIDER_ACTION / SEEKER_ACTION | Generic API works; small pilot intake/queue avoids founder CLI |
| GOVERNED ACTION | PROVIDER_ACTION; AUTOMATED authorization/idempotency | Pharmacy release must remain pharmacist controlled; owner/AI cannot replace reviewer |
| HANDOFF | AUTOMATED + PROVIDER_ACTION | Existing one-use auth handoff; pharmacy dispatch/POD requires explicit operator evidence |
| AUDIT | AUTOMATED | Existing transactional record; add pilot/order correlation and intervention event |
| OUTCOME | PROVIDER_ACTION / MANUAL_BACKOFFICE | Verify external result; do not infer completion from request creation or founder click |
| FOLLOW-UP/NEXT ACTION | PROVIDER_ACTION today | Manual task is implemented; automatic refill is out of first-order scope |

Do not identify every owner/admin action as a founder intervention. Record an intervention only when the designated founder actually performs an exceptional operational action, with account/loop, role/category, sanitized reason, start/end/duration and resolution. Formula: total recorded founder interventions for verified completed pilot loops / count of those loops; also retain interventions on failed/abandoned loops separately so the numerator is not silently lost. No number calculated from synthetic automated API calls is a real independence metric.

## G8.8 Executable Progression

| Stage | Execution | Exit Evidence / Stop Condition |
|---|---|---|
| A. Internal/synthetic | CURRENT supported care loop PASS; next batch is bounded synthetic pharmacy order slice | One valid order plus consent/reviewer/tenant/replay/uncertain payment/POD negatives; no fake external success |
| B. Controlled known-user | After bounded capability proof and specific production-data authorization, known user/provider exercises intake/review without live payment/dispensing by default | Usable UI, real tenant/role, explicit consent and auditable attempts; stop on leakage, unsafe approval or unverifiable attribution |
| C. First real provider + user | Separately approve one identified pharmacy, qualified reviewer, user, medicine scope, real order, collection/delivery method and exception owner | Actual accepted quote, verified payment/collection state, pharmacist-approved stock/pack, attributed delivery and follow-up; manual external bridge allowed but labelled manual |
| D. First 10 verified loops | Repeat same bounded wedge, no new geography/specialty engine | Verify every completed loop against external evidence; capture failure reason, time, repeat identity and founder intervention; fix only reproduced blockers |
| E. First 50 | Promote only after review of measured D results and cost completeness | No unresolved critical/high unsafe failure; matched records/POD, true margins and intervention trend. Honour existing recoverable-backup-before-meaningful-PHI-scale requirement |
| F. First 100 | Repeat the same staffed operating loop; automation only for measured repetitive bottlenecks | No fabricated transactions; deterministic exception owners/reconciliation; follow-up and repeat-order evidence |
| G. Repeatability/economics threshold | Agree numeric thresholds with the user using actual measured data before promotion | Verified completions, reconciled contribution margin/unknown costs, repeat rate, completion time and founder intervention approaching zero; no profitability/scale claim from software tests alone |

Pilot -> Fix -> Scale loop: execute approved bounded loop -> verify external result and ledger -> capture failure/intervention -> reproduce concrete blocker -> smallest fix/regression -> rerun affected loop -> review measured promotion criteria. No architecture redesign or recursive audit. Stop advancement for wrong-tenant exposure, missing reviewer/consent, uncertain payment/delivery treated as success, missing event linkage or unaccepted safety issue.

## Smallest Next Batch

Only the pharmacy first-order vertical slice described in GATE-8-PHARMACY-PILOT.md: scoped intake/order/quote, pharmacist release, manual payment/fulfilment evidence states, CRM/audit/follow-up link and intervention metrics, with one synthetic E2E proof. Do not build inventory sync, live payment gateway, automated courier, OTP service, refill engine, giant analytics or additional specialty packs. Schema/production changes and real transactions require fresh explicit approval.

## Evidence and Execution

- GATE-8-READINESS-MATRIX.md: current readiness, failure classifications and twelve pilot metrics.
- GATE-8-GOLDEN-LOOP.md / gate8-golden-loop-20261006.json: eleven stage boundaries, 33 checks, 29 audits/13 timeline events and truthful REAL/SYNTHETIC/MOCKED labels.
- GATE-8-PHARMACY-PILOT.md: eighteen pharmacy items, minimum first-order backlog and eleven economics measures.
- gate8-targeted-regression-20261006.json: action-execution.test.ts 12 tests and whatsapp-handoff.test.ts 4 tests, all PASS.
- gate8-startup-harness-failure-20261006.json: retained failed local startup attempt; two starts failed before fixture setup, no production effect.

The runner requires memory-only local Supabase CLI status in GATE8_LOCAL_STATUS_JSON, rejects production/local credential mismatch before fixtures, blocks external browser/SDK transport, creates only unique synthetic local users and cleans up its owned local server/browser. It never prints status credentials, passwords, cookies, tokens, subject/tenant IDs or request bodies. Existing local stack and synthetic records retained; no reset/delete.

GATE_8_VERDICT=OPEN
ONLY_BLOCKERS_TO_FIRST_REAL_PILOT=Bounded pharmacy order/reviewer/quote/payment-delivery evidence capability and usable intake; identified compliant pharmacy/qualified reviewer/consenting user and approved external bridge; linked completion/intervention/cost instrumentation; explicit approval for the specific real-order/production-data operations.
