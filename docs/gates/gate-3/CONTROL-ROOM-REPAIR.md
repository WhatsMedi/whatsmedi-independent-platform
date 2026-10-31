# Build Control Room source-of-truth repair — 2026-09-27

Supporting Gate 3 work only. Gate 3 remains OPEN; Gate 4 was not started. No live migration, database modification, staging, commit, push, reset, clean, restore or stash.

## 1. Root cause

`src/whatsmedi/build-control/gates.ts` mapped Gates 3–8 to literal `NOT STARTED`. The existing CHECK NOW button already fetched `/api/build-gates` without cache, but that endpoint never consumed Gate 3 evidence. Refreshing the same static state could not repair the badge.

## 2. Inspected sources and original provenance

| Display/source | Original origin |
|---|---|
| Gate names and later-gate state/descriptions | STATIC CODE |
| Gate 1 closure | EVIDENCE FILE + FILESYSTEM + SHA-256 checks against MANUAL CONFIG |
| Gate 2 closure | EVIDENCE FILE + phrase matching; descriptions/counts duplicated in STATIC CODE |
| Gate evidence links/count | MANUAL CONFIG allowlist; file readability |
| Closed-gate header | DERIVED STATE in UI |
| CHECK NOW | API requests; no new test/build execution |
| Asset-health counts | DERIVED STATE from asset API classifications |
| Asset health | FILESYSTEM, local Git commands, HTTP reachability, environment-presence checks and some STATIC CODE claims |
| Gate 3 local results | TEST RESULT / BUILD RESULT logs and verification-summary.json, previously ignored by dashboard |
| Hosted Gate 3 proof | UNKNOWN; no accepted hosted evidence |

Inspected `gates.ts`, `gates.test.ts`, `gate1-evidence-hashes.json`, `src/app/build-control/page.tsx`, `gate-overview.tsx`, both build-gates API routes, asset-health route, frozen Gate 2 closure report, Gate 3 continuation/test/build/typecheck evidence, and installed Next.js route/page documentation.

## 3. Files changed/created

Changed:
- `src/whatsmedi/build-control/gates.ts`
- `src/whatsmedi/build-control/gates.test.ts`
- `src/app/build-control/gate-overview.tsx`
- `src/app/build-control/page.tsx`
- `src/app/api/build-gates/route.ts`

Created:
- `src/whatsmedi/build-control/evidence.ts`: preserved catalog, Gate 3 allowlist, filesystem readers scoped to docs/gates.
- `src/whatsmedi/build-control/historical-closures.json`: explicit historical certificates referencing existing Gate 1/2 closure reports and their current verified hashes. Original closure evidence unchanged.
- `docs/gates/gate-3/control-room-pre-live-audit.json`: structured copy of the prior audit's findings and qualified checklist.
- This report and `control-room-evidence-20260927/` verification artifacts.

## 4–5. State model before/after

Before: CLOSED / IN PROGRESS / NOT STARTED, with later gates hardcoded.

After: typed work states NOT_STARTED / IN_PROGRESS / BLOCKED / READY_FOR_CERTIFICATION / CLOSED / REGRESSION_DETECTED; historical closure state/date separate from work state, integrity and current checks. Active Gate 3 derives from recorded implementation/verification evidence, not source-code existence. No automatic closure from passing tests. Gates without registered work/closure evidence remain NOT_STARTED. Future gate certification requires explicit registration of reviewed closure evidence; arbitrary report text cannot close a gate.

## 6. Evidence sources

Gate 1 retains all eight original evidence hashes. Gate 2 retains its explicit 26 September closure report. The separate historical certificate registry preserves the decision when evidence is missing or changed, while emitting integrity/regression warnings.

Gate 3 reads its continuation report, verification-summary.json, verbose 81-test regression log, typecheck log, final build log, and the structured pre-live audit. The recorded 13/26 baseline is displayed alongside **12/26 audit-qualified checkpoints (46% rounded)** because observation-value fidelity is defective. This does not quantify implementation progress. The checklist uses the existing local A–M plus hosted A–M model; the new audit record identifies the withheld criterion and limits of local concurrency, reopen and SSR proof.

Each result exposes source classification, path, filesystem modification timestamp, freshness, and evaluator explanation. File mtime is not relabeled as a test execution timestamp. Last verification is UNKNOWN when the source summary does not record an exact verifiedAt value.

## 7. Evaluator logic

One server evaluator reads registered evidence on every request. Parsing errors/missing files produce UNKNOWN. Contradictory error logs override successful old summaries. Test totals must agree with the recorded per-gate counts. Freshness uses a documented 72-hour rule; stale or future timestamps cannot yield PASS. Historical closure does not expire.

Sequential evaluation locks later gates behind any open predecessor. Out-of-sequence active work is surfaced as REGRESSION_DETECTED. Current focused regression failure generates a warning against historical closure, without claiming attribution to a particular gate or erasing the closure date.

## 8. CHECK NOW

CHECK NOW and the existing 15-second polling fetch the dynamic Node API with no-store. Each request rereads files and metadata and returns a new checkedAt. Duplicate concurrent refreshes are suppressed. A failed gate refresh clears the displayed snapshot to UNKNOWN instead of leaving old green badges visible. Existing asset-health functionality remains intact and independent of gate certification.

Browser verification clicked CHECK NOW. The visible repository timestamp advanced from `2026-09-27T06:27:58.734Z` to `2026-09-27T06:28:13.191Z`. The UI rendered the expected cards, header, pending hosted checks, audit blockers and evidence disclosure controls. No error overlay was visible.

## 9. Current state

| Gate | Work state | Closure |
|---|---|---|
| 1 | CLOSED | CLOSED, 2026-09-26 |
| 2 | CLOSED | CLOSED, 2026-09-26 |
| 3 | IN_PROGRESS | OPEN |
| 4 | NOT_STARTED, locked | OPEN |
| 5 | NOT_STARTED, locked | OPEN |
| 6 | NOT_STARTED, locked | OPEN |
| 7 | NOT_STARTED, locked | OPEN |
| 8 | NOT_STARTED, locked | OPEN |

Header: **2 CLOSED / 1 IN PROGRESS / 5 NOT STARTED**.
Current gate: **GATE 3 — HEALTH OS**. Phase: **PRE-LIVE CERTIFICATION**.

## 10–12. Validation

- Exact test file: `src/whatsmedi/build-control/gates.test.ts`.
- Command: `npx vitest run src/whatsmedi/build-control/gates.test.ts --reporter=verbose`.
- **1 file, 19 passed, 0 failed, 0 skipped; exit 0.**
- `npm run typecheck`: **exit 0**.
- `npm run build`: **exit 0**.
- Browser: actual localhost page rendered; CHECK NOW advanced server-evaluation timestamp.
- HTTP: `/api/build-gates` returned all eight expected states; saved as `control-room-evidence-20260927/evaluated-api.json`.
- Preservation: **167 snapshotted Gate 1/2 evidence files checked, 0 changes; 0 staged files.**

Logs: `control-room-evidence-20260927/tests.log`, `typecheck.log`, `build.log`. Existing Next middleware/Edge/parent lockfile warnings remain; filesystem evidence reads are now scoped to docs/gates instead of the repository root.

## 13. Remaining limitations

- CURRENT means recently modified, readable recorded evidence—not a fresh test execution or hosted proof. Mtime is not a cryptographic freshness guarantee.
- The accepted checklist is a reviewed evidence register, not an automatic proof of clinical behavior. Known Gate 3 blockers remain displayed.
- Repository evidence must exist in the deployed runtime. Missing files correctly yield UNKNOWN/integrity warnings. No deployment was performed.
- The preserved asset-health panel has its own legacy capability claims and conservative NOT PROVEN labels. They do not certify gates and were not promoted based on closure.
- Gate 1/2 check rows show UNKNOWN where current results are not independently parsed; historical closure and original evidence remain accessible.
- The refresh does not run shell tests/builds, apply migrations, or mutate a database. The pre-existing asset-health endpoint separately performs read-only endpoint reachability checks.
- Hosted Gate 3 E2E/read-back, independent concurrency, synthetic cleanup and final certification remain pending.

## 14. Screen

`http://127.0.0.1:3000/build-control` — localhost development server left running and the Codex browser tab retained. The evidence API is `http://127.0.0.1:3000/api/build-gates`.
