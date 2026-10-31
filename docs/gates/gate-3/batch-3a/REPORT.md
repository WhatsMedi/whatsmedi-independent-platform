# Gate 3 Batch 3A — local repair and certification

2026-09-27, Asia/Calcutta. **Gate 3 IN PROGRESS.** Gate 1/2 remain frozen; Gate 4–8 not started. No hosted SQL, migration, Auth change, external WhatsApp delivery, real provider transaction, staging, commit or push occurred.

## Result and eight blockers

| # | Original blocker | Classification | Evidence / remaining limit |
|---|---|---|---|
| 1 | Observation reconstruction/missing values | RESOLVED LOCALLY | Integer, decimal, zero, coded text, empty text, units, code system, timestamps, source, actor/account/person; history and reopened Patient 360 exact comparisons. Missing/null/Boolean/numeric-string rejection at application and RPC boundaries. |
| 2 | Canonical Patient 360/session integration | RESOLVED LOCALLY | Existing requireAuthorizedProvider → requireRole/getCurrentAccount → current profile authorization → existing Patient 360 → durable Health OS. Real production auth decisions with synthetic getUser transport; invalid/missing session, nonexistent user, stale role and wrong account denied. Hosted Auth/cookie/browser acceptance remains unproved. |
| 3 | Independent reconstruction and session contention | PARTIAL | A separate Node/Vitest process opens the same closed on-disk database, obtains a new authorization, creates new Supabase client/repository and reconstructs zero/unit/history via Patient 360. Same/different payload contention passes across repository instances, but one PGlite database session serializes requests. Independent DB-session contention remains unproved. |
| 4 | Write isolation / privilege matrix | RESOLVED LOCALLY | See matrix below, denial rollback, current consent/role checks, unchanged original event/ledger. Catalog checks cover anon/authenticated/service_role RPC and ledger mutation privileges. |
| 5 | Synthetic cleanup design | RESOLVED LOCALLY | Exact run manifest, ownership evidence, all-or-nothing retirement, no deletion, immutable retention, unrelated-row protection and idempotent audit. A hosted transaction adapter and dedicated approved test actor must be prepared before use. |
| 6 | Migration/history/recovery procedure | RESOLVED LOCALLY | HOSTED-MIGRATION-RUNBOOK.md and proposed catalog scripts; exact single-file apply + verified-only migration repair, uncertain-state decision table. Actual hosted predecessor/schema/history not inspected in this batch. |
| 7 | Hosted certification | PENDING HOSTED PROOF | 0 hosted runs. Hard stop respected. |
| 8 | Final regression / closure evidence | PARTIAL | Batch evidence, full local Gate 3, Control Room regression, typecheck/build passed. Final broader regression and hosted acceptance remain closure prerequisites. |

**Blockers 1–6 are not all eliminated:** five locally resolved; #3 still partial. No Gate 3 closure declaration.

## Implementation and exact proof

Repaired the underlying observation persistence fallback that fabricated values from labels. The command and SQL now accept existing canonical numeric/text fields and reject missing values. Reconstruction exposes valueNumeric/valueText/unit/code/codeSystem plus accountId/personId/recordedBy. Event metadata preserves scalar zero/empty text rather than dropping non-strings; immutable observation history carries the value, unit, code and measured timestamp. No second observation table/model was introduced.

Numeric contract is finite JSON/JavaScript numbers within safe magnitude; tested 120, 36.75, 0. Text includes an explicit empty string, not null. Native Boolean values are not part of the canonical numeric/text schema and are rejected, never coerced. Arbitrary-precision legacy NUMERIC read fidelity is outside this contract and is not claimed. Both canonical value columns can be represented. Source references remain `healthos:<ingestKey>`; recorded_by and account/person are server-authorized, never supplied as trusted input.

The existing Patient 360 page gains the durable projection and Health OS link. Its original operations, controls, communications, timeline and audit remain. Missing Gate 3 RPC (42883/PGRST202) retains separately authorized Gate 2 activity with an explicit unavailable state; other errors are not treated as deployment absence. A local function-absence test proves compatibility before hosted migration. The patient subpage displays actual observation values. No Gate 2 auth module or closure evidence changed.

Child-runtime proof creates no network connection: a new synthetic Supabase transport calls real local SQL functions. Parent PGlite is actually closed before child open, then reopened afterwards. The inherited fixture has a non-idempotent close, so only its already-closed handle's redundant close is made harmless; storage reads/writes and authorization are not mocked. Child process asserts its PID differs and reconstructs event/fact metadata from disk. Its separate one-test run must succeed for the parent test to pass.

No local postgres/psql executable was found on PATH. Docker CLI exists but its local engine pipe is absent. This is why independently concurrent database sessions are still marked partial, not silently equated with Promise.all over PGlite.

## Exact commands and results

Final local certification:

```powershell
npx vitest run src/whatsmedi/health-os/health-os.test.ts src/whatsmedi/build-control/gates.test.ts --reporter=verbose
npm run typecheck
npm run build
```

| Run | Files/tests | Result |
|---|---|---|
| Gate 3 Health OS | 1 file, 44 tests | 44 passed, 0 failed, 0 skipped |
| Control Room regression | 1 file, 19 tests | 19 passed, 0 failed, 0 skipped |
| Combined final parent run | 2 files, 63 tests | exit 0 |
| Nested independent runtime | runtime-reader.case.ts, 1 test | passed; asserted by parent; not double-counted in 63 |
| Typecheck | npm run typecheck | exit 0 |
| Production build | npm run build | exit 0 |

Final logs: `local-certification-final.log`, `typecheck.log`, `build.log`. Next build lists Patient 360, Health OS page and API. Existing warnings concern parent lockfile, middleware convention and Edge Runtime deprecation. No framework upgrade was attempted.

Smallest-first runs used `-t 'observation|canonical session|write isolation|denies .* writes'`, then `-t 'canonical session|separate Node'`, then the complete Health OS file. Diagnostic failures were test-router context, inherited fixture double-close, and child transport identifier validation rejecting the digits in patient_360. Those infrastructure defects were repaired; auth, RLS and production assertions were not weakened. Earlier diagnostic logs remain and are superseded by the final successful log. Windows sandbox EPERM prevented worker startup; approved local worker execution resolved it. The historical full repository regression was not run.

## Write privilege matrix (local actual results)

| Actor | Resource account | Person account | Consent | Role | Expected | Actual |
|---|---|---|---|---|---|---|
| Verified fixture A | A | A | Active care coordination | owner | Allow write | PASS; durable fact/event/ledger/audit |
| Fixture B | B | A | No matching grant | owner | Deny | 42501; first tenant ledger unchanged |
| Unauthenticated HTTP request | none | A | irrelevant | none | Deny | 401, GET and POST |
| Forged copy of A capability using elevated client | A | A | active | owner-shaped object | Deny | 42501 before persistence |
| Unknown/foreign actor through raw service RPC | A | A | no matching grant | absent/foreign | Deny | RPC error 42501 |
| A, already-issued capability | A | A | revoked | owner | Deny original/replay | 42501 |
| A with backdated command | A | A | expired by wall clock | owner | Deny | 42501 |
| A, real second person | A | A | missing | owner | Deny | 42501 on read and write |
| A, already-issued capability | A | A | active | changed to agent | Deny clinical write | 42501; fact count unchanged |
| A session | A | A | active | viewer | Deny | requireAuthorizedProvider rejects; stale capability also denied |
| B replaying A key/person | B | A | missing | owner | Deny cross-tenant replay | 42501; original A event preserved |
| anon/authenticated database roles | ledger / RPC | n/a | n/a | SQL role | No mutation / no RPC | Catalog privilege assertions pass |
| service_role database role | ledger / RPC | n/a | n/a | SQL role | Record/snapshot only, no direct guard or ledger mutation | Catalog assertions pass; application negatives above remain authoritative |

Malformed identifiers, immutable event UPDATE/DELETE, terminal status rewrites, event-insert failure and audit-insert failure also remain covered. Denial audits and transaction rollback are verified. Application security does not claim to constrain a database superuser.

## Cleanup / hosted readiness

`testing/synthetic-cleanup.ts` checks exact marker and ownership for every API/consent row inside one transaction, before any mutation. It revokes only the owned key and grants, emits one retirement audit, and keeps history. Mismatched person/run fails before credential revocation. Running twice succeeds without a second audit. An unrelated person's conditions/timeline remain byte-equivalent projections; immutable synthetic event remains; access/replay after retirement is denied.

The hosted design reuses an approved synthetic actor and creates no Auth user (ledger Auth FK would otherwise impede deletion). No real provider account may be borrowed. Full synthetic identity/contact/journey/fact/ledger/consent/audit anchors remain intentionally, with exact retained IDs in the hosted receipt. The revoked key retains only its hash. Hosted adapter, real-session acceptance, independent-session tests and cleanup verification are still pending. The runbook explicitly requires harness readiness before APPLY, even though PRECHECK itself is the next safe hosted step.

Migration SHA-256: `30737BD753D559B2BA52AB35CA125E67FF34FD360CE37CC1D7C777236B7C2F72`.

Only local CLI `migration repair --help` was executed to verify syntax; no hosted database/project command was run. The CLI required approval for its local telemetry metadata write. Proposed read-only precheck/postcheck scripts have not been certified against the actual hosted catalogs.

## Evidence-based percentages

Use the user-specified A–M capability list (13 criteria), with one local and one hosted checkpoint each. No partial credit. Conservative implementation credit also requires the local proof of its complete requirement; presence of SQL alone earns no credit for J.

| Criterion | Local / implementation credit | Hosted credit |
|---|---|---|
| A longitudinal health state | 1 | 0 |
| B durable repository | 1 | 0 |
| C account/person isolation | 1 | 0 |
| D consent-aware access | 1 | 0 |
| E deterministic event ordering | 1 | 0 |
| F journey linkage | 1 | 0 |
| G appointment/action linkage | 1 | 0 |
| H follow-up/outcome linkage | 1 | 0 |
| I deterministic operational NBA | 1 | 0 |
| J replay/idempotency including independent-session contention | 0 (partial) | 0 |
| K durable independent-runtime read-back | 1 | 0 |
| L canonical patient timeline integration | 1 | 0 |
| M auditability | 1 | 0 |

- Implementation completeness supported by proof: **12/13 = 92.3%**.
- Local verification completeness: **12/13 = 92.3%**.
- Hosted verification completeness: **0/13 = 0%**.
- Overall closure readiness: **12/26 = 46.2%**.

This is checkpoint coverage, not elapsed work or deployment probability. Older reports use different evidence qualifications; they are historical and are not edited. Final regression, hosted harness readiness and cleanup execution remain mandatory even though not added as arbitrary percentage points. The Control Room's pre-existing historical register was not silently promoted by this batch.

## Files and preservation

Seven existing files modified in place:

- src/whatsmedi/health-os/types.ts
- src/whatsmedi/health-os/validation.ts
- src/whatsmedi/health-os/supabase-repository.ts
- src/whatsmedi/health-os/health-os.test.ts
- src/app/provider/patients/[personId]/page.tsx
- src/app/provider/patients/[personId]/health-os/page.tsx
- supabase/migrations/20260927090000_whatsmedi_health_os_transactions.sql (LOCAL ONLY)

Four new code/harness files:

- src/whatsmedi/health-os/patient360.ts
- src/whatsmedi/health-os/testing/runtime.config.ts
- src/whatsmedi/health-os/testing/runtime-reader.case.ts
- src/whatsmedi/health-os/testing/synthetic-cleanup.ts

New documentation/evidence: HOSTED-MIGRATION-RUNBOOK.md and this batch-3a directory (report, catalog proposals, before hashes, changed-file list, command logs, verification summary and Git snapshots). Existing service/order/NBA and all valid inherited work preserved. Gate 1/2 authorization/transaction implementations and tests are unchanged; the existing Patient 360 page has the additive integration described above. **167 Gate 1/2 evidence files hashed, 0 changed.**

Repository: C:/Users/pc/WhatsMedi/wacrm. Branch medcaregpt-platform-20260922; HEAD 84354f8af1c881dc0c7b1ec492088aa836b1834f. Existing dirty tree retained: 25 tracked modifications, 562 untracked individual files, 0 staged. Exact final individual-file status is in `git-after.txt`; no commit or push.

Next hosted action requires separate authorization: read-only target/history/security PRECHECK in HOSTED-MIGRATION-RUNBOOK.md §1. Applying the migration and executing synthetic certification are not authorized by this report.
