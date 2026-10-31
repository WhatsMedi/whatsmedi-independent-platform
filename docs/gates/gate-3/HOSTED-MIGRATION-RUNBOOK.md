# Gate 3 hosted migration and certification — PROPOSAL ONLY

> 2026-09-27 reconciliation correction: `20260926140000` is NOT a Gate 3 prerequisite. Frozen Gate 2 evidence explicitly records it as local-only and optional. The Gate 3 SQL requires none of its objects. See `PREDECESSOR-RECONCILIATION.md` for the controlling Option D plan. Historical CLI commands below are superseded: do not use CLI passwordless login-role initialization. Read inspection uses the verified dedicated read-only Management API; any future authorized mutation uses the explicit Management API operation in that plan. No older migration is to be applied or marked applied.

Batch 3A, 2026-09-27. Gate 3 IN PROGRESS. No commands below were executed against hosted Supabase. No permission to apply is implied. Gate 1/2 evidence stays frozen; Gate 4 is excluded.

## 1. PRECHECK

The next hosted step is read-only target/history/security verification, not APPLY. Require separate hosted authorization. Use existing credentials through the existing approved credential store; never pass secrets on command lines, print environment values, or save credentials in evidence. Verify CLI account/project metadata matches the intended WhatsMedi project `tyaittqixrzufrqbppqb`. Stop for a mismatch, unavailable credentials, or ambiguous project identity.

Proposed PowerShell commands (CLI help verified locally at v2.117.0):

```powershell
$gate3Cli = 'C:/Users/pc/AppData/Local/npm-cache/_npx/aa8e5c70f9d8d161/node_modules/@supabase/cli-windows-x64/bin/supabase.exe'
& $gate3Cli projects list
& $gate3Cli db query --project-ref tyaittqixrzufrqbppqb --file 'docs/gates/gate-3/batch-3a/hosted-precheck.sql'
Get-FileHash -Algorithm SHA256 'supabase/migrations/20260927090000_whatsmedi_health_os_transactions.sql'
```

Record sanitized catalog output, migration versions, SQL hash, operator/time and project identity. Compare protected function definitions, policy definitions, RLS and grants with frozen Gate 1/2 deployment evidence. Do not infer hosted state from local fixtures. Resolve any difference before proceeding.

Verify actual required objects, not the highest local migration filename. Required existing objects include canonical identity, health facts/events, scoped consent, audit and operational tables, plus `whatsmedi_require_permission`; application integration uses existing `whatsmedi_patient_360` and `whatsmedi_operate`. The optional `20260926140000` attribution extension and `20260926123000` signed-provider claim are not referenced by this Gate 3 path. Frozen Gate 2 reconciliation documents the deployed 120000–122000 effects with intentionally unreconciled history. Preserve that recorded baseline; do not replay or falsely mark any older migration. Investigate differences from that baseline, not its already-documented omissions.

Require: all four proposed functions, ledger table and trigger absent AND target version absent, or classify existing state under recovery below. Check database backups/recovery availability and no concurrent deployment. Snapshot protected function/policy hashes. Freeze the exact reviewed migration hash in the deployment record.

## 2. APPLY — only after separate approval and successful prechecks

Migration: `supabase/migrations/20260927090000_whatsmedi_health_os_transactions.sql`.

```powershell
& $gate3Cli db query --project-ref tyaittqixrzufrqbppqb --file 'supabase/migrations/20260927090000_whatsmedi_health_os_transactions.sql'
```

This targets one file; do not use broad `db push` in this dirty repository. It uses one BEGIN/COMMIT transaction and transactional NOTIFY. This path does NOT register migration history. No existing migration is rerun. Any timeout/transport failure is UNCERTAIN, not permission to retry.

Expected additive changes:

- One table `whatsmedi_health_ingests`: account_id, person_id, ingest_key, actor_id, payload, event_id, created_at. Composite PK/index (account_id, person_id, ingest_key), three foreign keys (scoped person/account, Auth actor, event), key-length check. No canonical table column/index changes.
- Four functions: `whatsmedi_health_os_guard(uuid,uuid,uuid,text,boolean)`, `whatsmedi_health_os_snapshot(uuid,uuid,uuid,text)`, `whatsmedi_health_os_record(uuid,uuid,jsonb)`, `whatsmedi_health_os_immutable_event()`.
- Trigger `whatsmedi_health_os_history_guard` on existing health_events. Existing Gate 3-tagged history becomes immutable to ordinary UPDATE/DELETE. Inventory prior Gate 3-tagged records before approval if any exist; do not silently assume none.
- Existing canonical facts/events/audit are written only by subsequent authorized requests, not the migration. Observation values use existing numeric/text/unit/code columns; absent values fail. Boolean observations unsupported. JSON numbers are finite and within the JS safe magnitude range; arbitrary-precision clinical numerics are not claimed. Existing higher-precision legacy values need a separate lossless contract before certification can claim support.

## 3. VERIFY SCHEMA and migration history

```powershell
& $gate3Cli db query --project-ref tyaittqixrzufrqbppqb --file 'docs/gates/gate-3/batch-3a/hosted-postcheck.sql'
& $gate3Cli db query --project-ref tyaittqixrzufrqbppqb --file 'docs/gates/gate-3/batch-3a/hosted-precheck.sql'
```

Compare returned function bodies with the exact reviewed SQL and local canonical output, not merely object names/counts. Verify all column types/nullability/defaults, three FK targets, key check, trigger body/enabled state and transactional atomicity. Recompare protected Gate 1/2 definitions/policies/RLS; zero unauthorized drift is required.

Only when schema is fully verified and target history is absent, record the verified application:

```powershell
& $gate3Cli migration repair 20260927090000 --status applied --project-ref tyaittqixrzufrqbppqb
```

This command changes migration history only; it is not a schema repair. Re-read the ledger and require exactly one applied target version. CLI may request existing database authorization; never fabricate a password or use a new credential. Stop for that specific authorization if unavoidable. If the entry already exists, do not repair it again. Store the exact SQL SHA-256 alongside evidence because ledger presence is not a content checksum.

## 4. VERIFY PRIVILEGES/RLS

Ledger RLS enabled, no anon/authenticated policies, no direct mutation grants to service_role. Only service_role executes snapshot/record; PUBLIC, anon and authenticated denied; direct guard execution denied. SECURITY DEFINER uses restricted pg_catalog/pg_temp search paths. Check actual hosted default privileges do not add unexpected grants. New functions must retain application account capability plus transaction-time clinical permission, actor membership, active scoped person, provider-specific current care-coordination consent. Elevated client alone is not an app authorization capability. Database administrators are outside this threat boundary.

Execute PostgREST negative requests for unauthenticated/foreign actor/person and stale consent/role; verify no returned health facts and no mutation. A cached schema error is a readiness failure, not a reason to rerun SQL. Confirm the existing transaction's NOTIFY has refreshed PostgREST; any explicit cache reload needs inclusion in hosted approval.

## 5. SYNTHETIC CERTIFICATION

Hosted harness/transport adapter is still pending; local Vitest fixture is NOT a hosted runner. Prepare and review that adapter before APPLY, with external delivery disabled/mocked and network allowlisted to the verified Supabase project. Do not run broad legacy live tests. Reuse a separately approved test-only verified actor/account; this design creates no Auth user, avoids real SMS, and requires no auth-provider change. If none exists, STOP for authorization rather than borrowing a real provider identity.

Generate run UUID once; persist a non-secret manifest: `runId`, accountId, personId, actorId, exact API key ID and newly granted consent IDs. Every marker is exactly `gate3-cert:<runId>`. Use a fresh canonical synthetic person; record entry command/receipt and every fact/event/ingest ID. Consent evidence must have exact marker, synthetic_fixture channel and grant operation. Temporary API key name must equal the marker, linked to this actor/account, with minimum scopes and short expiry. Keep plaintext only in memory; persist no password/token/API secret. Never reuse an existing patient consent: the consent operation may upsert it, so fresh-person isolation is mandatory.

Run six domains and canonical journey links, observation integer/decimal/zero/text/empty text/unit/code/time/source attribution, rejected missing/Boolean input, role/account/person/consent negatives, event/audit rollback, deterministic timeline/NBA and immutable history. Exercise real verified-session Patient 360 and API routes. Actual clinical conclusions, external WhatsApp and real provider transactions remain prohibited.

## 6. INDEPENDENT READ-BACK

Terminate writer runtime; start a separate reader process with a newly constructed Supabase client and freshly authenticated account authorization. Retrieve the same person through canonical Patient 360/Health OS, comparing exact fact values/provenance/times/attribution, event IDs, journey links, audit and operational NBA. Also verify real hosted session/cookie/browser acceptance; local SSR uses a synthetic getUser transport and cannot certify the hosted Auth service.

## 7. REPLAY/CONFLICT

Use separate processes and independently established database/PostgREST sessions. Barrier-release same-key/same-payload writers: exactly one fact/event/ledger, one original result, remaining safe replays. Same-key/different-payload: exactly one winner, deterministic 23505 conflict for loser. Same key in another tenant must never return/mutate first tenant data. Revoke consent between original and replay: replay denied. Capture counts via scoped read-back, not logs containing patient/credential data. This independent-session test is still missing locally.

## 8. CLEANUP — retire access, retain attributable synthetic history

Local reference: `src/whatsmedi/health-os/testing/synthetic-cleanup.ts`, tested against canonical tables. Its transaction adapter must be implemented/reviewed for hosted execution; do not claim it is presently a hosted command.

Use the exact manifest. Acquire run-specific advisory lock; lock and verify API row ID/account/creator/exact marker and each consent ID/account/person/provider actor with matching synthetic grant evidence. Abort whole transaction on any mismatch before mutation. Revoke only that API key and those consent IDs; append one run retirement audit. Re-run safely: revoked_at is unchanged and audit is not duplicated. No DELETE, wildcard mutation, trigger disabling or account/patient deletion.

Retain synthetic person/account linkage, contacts/journey anchors, facts, events, ledger payloads, consent/evidence, revoked credential row (hash only), and audit. Immutable events and ledger/actor references require durable attribution; preserving the full synthetic dataset avoids dangling or silently rewritten history. The dedicated test actor/account remains as a pre-existing anchor. No new Auth credential exists to delete. Record exact retained IDs/counts and rationale. Mark hosted test account as non-operational outside patient workflows before testing; no cleanup exemption for real data. Verify retired key cannot authenticate and revoked consent blocks read/replay. Confirm unrelated tenant/person rows unchanged. A different retention policy requires separate review, not disabling immutability.

## 9. EVIDENCE

Record project/time/operator, migration and predecessor hashes, before/after catalog and protected-contract comparison, ledger reconciliation, exact test commands/counts, separate process/session evidence, rollback/replay/negative matrix, sanitized read-back and cleanup receipt. No raw Auth response or credential values. Keep Gate 3 IN PROGRESS until hosted certification and final regression genuinely pass. Never modify frozen Gate 1/2 closure reports.

## 10. RECOVERY IF UNCERTAIN

1. Stop all writes and retries; preserve sanitized error and deployment timestamp/hash. Reconnect read-only to the verified project and rerun catalogs/history checks.
2. No target objects + no history: transaction likely rolled back. Confirm all protected contracts unchanged and no active transaction/deployer before a separately approved single retry.
3. All objects exactly match reviewed SQL + no history: committed schema with unrecorded history. Do not reapply. Complete postchecks, then the exact `migration repair ... --status applied --project-ref ...` above and re-read history.
4. All matching objects + one history row: already applied. Do not rerun SQL or repair; proceed with certification only after privilege checks.
5. Any subset, divergent definition, unexpected grant, or history without matching schema: inconsistent external state. The migration's transaction should prevent a normal partial apply; investigate concurrent/manual changes. Stop. Produce a targeted corrective migration or approved backup recovery plan; do not drop objects, mark history reverted, or blindly reapply.
6. If application functionality fails after a correct migration, keep the additive schema/history intact, block Gate 3 exposure and diagnose with read-only checks. Do not roll back Gate 1/2. Any DDL correction or backup restore requires separate reviewed authorization.

No hosted step was executed by Batch 3A. The nine-item authorization packet is: migration (§2), command (§2), DB changes (§2), security (§4), prechecks (§1), recovery (§10), synthetic plan (§5–7), cleanup (§8), exact sequence (§1–10).
