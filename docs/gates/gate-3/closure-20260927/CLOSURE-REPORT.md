# Gate 3 — Health OS operational closure

Closure date: **27 September 2026 (Asia/Calcutta)**. Gate 1 and Gate 2 remain frozen. Gate 4–8 remain NOT STARTED; Gate 4 is not authorized.

## Hosted execution

Project `tyaittqixrzufrqbppqb`; synthetic run `320fd2b0-3786-435d-8e10-7051481f2941`.

The approved `20260927090000_whatsmedi_health_os_transactions.sql` was applied once. It was not replayed. Its SHA-256 remains `30737BD753D559B2BA52AB35CA125E67FF34FD360CE37CC1D7C777236B7C2F72`. Hosted defaults initially granted excessive EXECUTE on two internal helpers. The separately authorized revocations removed only service_role EXECUTE on `whatsmedi_health_os_guard(uuid,uuid,uuid,text,boolean)` and `whatsmedi_health_os_immutable_event()`. Independent full-catalog comparison found no other schema, RLS, or privilege changes. Canonical record/snapshot RPCs subsequently succeeded against the hosted database.

After certification, only version `20260927090000` was registered in migration history. Its two stored text entries are the already-executed original migration and authorized hardening transaction. Read-back hashes match both texts; all 50 predecessor version/name entries are unchanged. No historical predecessor was applied or marked applied. The optional `20260926140000` remains unapplied.

Exactly two disposable synthetic Auth actors were created in separate accounts. No real identity, SMS/email/WhatsApp delivery, or real provider transaction was used. The first runner passed 33 named checks, then falsely rejected a successful PostgREST fixture update because the harness treated normal null mutation data as an error. Its original FAIL evidence remains intact. The harness response handling was corrected; the remaining ten checks passed using the same actor, without creating another identity. The independent authenticated child-process test also passed. This is a segmented certification with an explicitly documented harness interruption, not a claim that the original Vitest invocation passed.

## Proven scope

Canonical person/account identity and consent feed durable Health OS facts and events across condition, medication, allergy, observation, document/report and encounter domains. Numeric zero, decimal, unit, text (including empty text), code/system, source, attribution and effective time survived hosted read-back. Missing observation values were rejected. Patient 360 combines this state with the existing Gate 2 journey, appointment, CRM task, follow-up and outcome chain. Operational Next Best Action reports pending review/follow-up work; it does not infer clinical conclusions. Unverified source data stays unverified.

An independently authenticated child runtime reconstructed the same person and events. Separate database backend PIDs proved equal-key replay and conflicting-payload contention; the ledger contained one entry. HTTP concurrency also returned the same event once. Missing, expired and revoked consent denied access; revoked consent denied replay. Unauthenticated, wrong-account, foreign-person, malformed-identifier, stale-role and forged application capability access were denied. The internal helper was directly inaccessible to service_role. Terminal facts could not reopen, event edits were rejected with unchanged read-back, and timeline ordering was deterministic. Constraint failures and an intentionally failing enclosing transaction left no partial facts/events/audit/ledger writes. Ordinary database administrators remain outside application authorization threat claims.

## Cleanup and evidence integrity

25 exact-ID disposable records were deleted after reference checks. 189 public rows remain as immutable event/audit/consent/replay/journey evidence, required foreign-key anchors, and viewer-only security tombstones; the two banned Auth rows are additional required identity anchors. The exact keys and retention reasons are in `../hosted-certification-20260927/cleanup-plan.json`. Retained provider and service records are inactive. All synthetic consents are revoked. Both actors have replaced unknown passwords, verified bans, viewer roles, zero sessions and zero usable refresh tokens. No synthetic credential was saved to source, logs, evidence or Git.

Independent read-back confirmed every planned deletion and retained key. Server-side fingerprints across 77 public tables, excluding the manifest-owned synthetic records, are identical before and after. All 167 protected Gate 1/2 evidence files retain their original hashes.

## Final verification

- Focused offline regression: **126 passed, 0 failed, 0 skipped; 9 files**. Gate 1: 30; Gate 2: 28; Gate 3: 44; Control Room: 24. A nested local fresh-process read-back also passes. This is the required Gate 1–3 regression, not the broad legacy live suite.
- Typecheck: **PASS**, exit 0.
- Production build: **PASS**, exit 0. Existing Next.js middleware/Edge Runtime deprecation notices remain; no Gate 4 migration was undertaken.
- Hosted certification: **43 named checks passed across the initial and continuation segments**, plus the independent authenticated runtime test. Original harness failure and its recovery are retained, not erased.
- Mandatory acceptance: **26/26 (100%) within the Gate 3 operational scope**, consisting of requirements A–M under local verification and their hosted acceptance counterparts.
- Build Control uses the hash-verified certificate and mandatory proof predicates. Missing or contradictory proof cannot close Gate 3. Historical closure persists when verification becomes stale; current checks then show UNKNOWN. Gate 4 stays explicitly locked even after Gate 3 closure. Gate 2 non-blocking debt remains unproven.

## Evidence index

`certificate.json` binds this report, final logs, hosted summary, migration, history, cleanup and credential/privilege evidence by SHA-256. `hosted-verification.json` identifies the raw run artifacts and interruption. `regression.log`, `typecheck.log`, and `build.log` contain final command results. `frozen-evidence-check.json`, `git-status.txt`, and `git-diff-stat.txt` record preservation and working-tree state. Runtime Control Room verification is recorded separately in `control-room-verification.json`.

No commit, push, stage, reset, restore, stash, clean, or Gate 4 implementation was performed.
