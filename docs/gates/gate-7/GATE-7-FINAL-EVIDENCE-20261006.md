# Gate 7 Final Evidence - 2026-10-06

## Current Verdict
GATE_7_VERDICT=OPEN
GATE_8=NOT_STARTED
PRODUCTION_WRITES=0
DEPLOYMENTS=0
COMMITS=0

## Superseding Certified Local Candidate

Release tag gate7-rc-20261006 identifies the new allowlisted candidate commit, not the previously deployed SHA. Its exact SHA is recorded after local freezing in the original workspace evidence. See GATE-7-LOCAL-RC-CERTIFICATION-20261006.md for assembly, the corrected PowerShell NOTICE handling failure, unchanged assertions, unique fixtures and one final certification.

Final candidate: 154 Vitest PASS, 0 FAIL, 5 justified specialty skips, 17 files; 24 real integration PASS groups; typecheck/build exit 0; build 68 pages. One unrelated Gate 4 webhook feature test was excluded with its product branch per the approved allowlist. No passing certification suite was rerun. Three known-unit local transactional rehearsals PASS; no full replay or production migration. Unique fixtures preserved previous local data, and local restored counts/JWT isolation checks passed.

SOURCE_MANIFEST=1ad28e18b8e0728812cf70e9bbf09771809840e79e38255ea363adc43ddbc12b
MIGRATION_MANIFEST=43fc1bb626817c750a99553447d713d1333a03fbc706e03672cd37843572b07c
PRODUCTION_WRITES=0
DEPLOYMENTS=0
READY_FOR_PRODUCTION=NO
GATE_7_VERDICT=OPEN
GATE_8=NOT_STARTED

## Superseding Read-Only Parity Certification

Detailed evidence: GATE-7-PARITY-CERTIFICATION-20261006.md, gate7-parity-differences-20261006.json, gate7-parity-20261006.json and gate7-local-catalog-20261006.json. Every catalog mismatch and selected source path difference is enumerated. Existing local database catalog queries only were used; no migration/test/build rerun.

Local HEAD and deployed metadata SHA match 909c11762700b05e3824d0d014bf50a2c08fb849. Dirty-tree equivalence is not proven. Current selected source manifest SHA256 c59586f8474b2187977a1f0aa25d8454cf5a69e46841396dfea228c4c98bd66e covers 810 files, including legacy backups; 24 tracked modifications and 217 untracked entries differ from the reported commit. No immutable pre-test source snapshot exists in the inspected evidence, so this current manifest is not retrospectively asserted as the exact test input.

Fresh Railway metadata: deployment 600e02c5-f8bf-4841-b22f-75f3b0d7d9bf, SUCCESS, created 2026-10-05T12:19:18.940Z; image sha256:b7827c1f3ad68ebb473aefc7932a35cc2803235acffc7da47432a4e2b187d6a2. Source file-content parity is UNPROVEN; no source/build configuration/environment values were exposed.

Production migration history has 53 versions against 60 locally. Missing production history versions: 20260926090000, 20260926120000, 20260926121000, 20260926122000, 20260926123000, 20260926140000, 20261006120000. No production-only history versions. Missing history does not alone prove missing DDL.

Public catalog comparison: 743 fingerprint/object differences. Existing-object changed hashes: 42 columns, 42 constraints, 31 functions and 5 policies. Local-only objects: 5 columns, 2 constraints, 3 functions, 1 index and 2 triggers. Production-only entries: 610 grants. Tables/owners/RLS flags, schema fingerprint and existing indexes/triggers match within the selected scope. Fingerprints normalize CRLF, public qualification, policy role order and function ACL order; remaining changes can include other qualification/deparser or formatting differences, not necessarily semantic defects. Structural absence independently proves schema inequality. Function bodies/defaults were hashed server-side, not printed or retained. No application/Auth rows or PHI/PII were queried.

Backup metadata: successful read-only GET /database/backups; region ap-southeast-1; WAL-G enabled=true, PITR enabled=false, backups=[], physical_backup_data={}. There is no listed snapshot identifier/status/time to certify retention or recovery. Provider internal backup existence cannot be inferred either way. No backup operation, export, restore or billing change occurred.

GATE_7_TECHNICAL_VERDICT=OPEN
REMAINING_GATE_7_BLOCKERS=Recoverable retained production backup; source artifact attestation and migration/schema mismatch.

### Final Semantic Reconciliation

See GATE-7-FINAL-RECONCILIATION-20261006.md for all 24 tracked classifications, 217 categorized paths, exact release/dependency allowlist, all seven migration decisions and the unexecuted closure sequence. Data files: gate7-release-classification-20261006.json, gate7-reconciliation-20261006.json, gate7-semantic-local-20261006.json, gate7-semantic-production-20261006.json and the two gate7-function-tokens files. Catalog queries read no application rows; function/default bodies were hashed server-side and not exposed.

RAW=743; REPRESENTATION_ONLY=92 (42 default qualification, 42 FK deparser, 5 policy qualification, 3 function formatting/comment changes). Policy expression and dependency identities match after normalization. Three action function token hashes match with quoted strings preserved; signature, security/config/owner and ACL components also match. The operate wrapper token hash does NOT match; local foreign-service authorization guard is absent in production.

EXPECTED_ENVIRONMENT_ACL=637 (610 table entries, 27 function ACL-only differences). These are actual access metadata differences, not 637 proven vulnerabilities or formatting-only changes. Preserve/reproduce approved environment defaults rather than blanket revoke them. Existing server-mediated provider/service/command/handoff/CRM boundaries match. Ownership fingerprints match; no extension/system remediation identified. RLS/policy semantic differences=0 within this catalog scope, not a new authenticated production RLS execution proof.

REAL_APPLICATION_DDL=14: twelve journey columns/FKs/trigger functions/triggers/index objects, one absent signed-provider claim RPC, one changed operate authorization wrapper. These form three reviewed DDL units: 20260926123000, 20260926140000 and 20261006120000. The other four missing versions are history-only candidates, with role/provider/journey reference-seed attestation still conditional because no rows were inspected. Required grants in the last migration already exist in production. Do not reapply non-idempotent original creates/renames or invent completed history without verified state.

Canonical candidate proposal: tracked baseline plus 11 required modified-file hunks, 21 new app/helper files, original 60-file migration chain, required proof fixtures/configs/production guard and sanitized evidence. Twelve unrelated modifications and the build-control tracing change stay out of that candidate but remain untouched in the original workspace. Mixed webhook Gate 4/5 hunks must be separated locally before final regression; no separation performed here. No critical isolation bypass is proved; two HIGH function blockers and MEDIUM additive journey drift require reconciliation, plus the independent CRITICAL backup blocker.

No suite, typecheck/build, migration replay, Docker setup, backup metadata recheck, backup operation or deployment was performed in this reconciliation task. GATE_7_VERDICT=OPEN; GATE_8=NOT_STARTED; PRODUCTION_WRITES=0; DEPLOYMENTS=0; APPROVAL_REQUIRED=NONE for planning only.
PRODUCTION_WRITES=0
DEPLOYMENTS=0
CONFIG_CHANGES=0
GATE_8=NOT_STARTED

This final full-stack batch supersedes the earlier synthetic-only/no-Docker reports. Real LOCAL B2B proof and local database recovery now PASS. Production backup recoverability and deployed parity remain unproven; local success does not close those gaps.

## Runtime Proof
Artifact: [real local results](gate7-real-local-proof-20261006.json).
Harness: scripts/gate7/local-b2b-proof.mjs; reproducible commands and safety notes: scripts/gate7/README.md.
Final runner exit 0: 24 named runtime check groups PASS, no failed final group.

- Full Docker stack: PostgreSQL, Supabase Auth, PostgREST, Kong and required default platform services; optional Studio/analytics/edge/image proxy excluded.
- CLI 2.113.0; API 127.0.0.1:54321; database 127.0.0.1:54322; Redis 127.0.0.1:6387; temporary Next dev server 127.0.0.1:3107.
- Guard rejects production project tyaittqixrzufrqbppqb, production credential ref, malformed/unapproved URLs and remote database URLs. Real runner also requires loopback API/database, fixed local Docker targets and validated local network. No production fixture fallback.
- Two independent confirmed synthetic owners, real signup-trigger profiles/accounts, two provisioned DOCTOR workspaces; three additional synthetic users exercise admin/agent/viewer roles. IDs are distinct and never taken from production.
- Real browser password login and Supabase cookies for A and B. Server getUser/session resolution is NOT mocked. Separate authenticated PostgREST clients obtain real JWTs.
- Browser service creation through the existing service form persists under A. B workspace remains B even with an A account query override. Foreign account/body/resource attempts in both directions return 403.
- All tested API 403 denials require an error envelope, no data payload, no tenant/user IDs and no handoff destination. Foreign reads return no payload; failed foreign service creates persist zero rows.
- Owner operation succeeds; admin workspace succeeds; agent/viewer privileged actions denied; anonymous page/API denied; role revocation takes effect on the next request; expired entitlement, unknown action and invalid handoff fail closed.
- Handoff created through actual cookie-authorized API; B consumption denied; A consumes via real browser button/navigation; second consumption denied.
- Durable audit/event read-back verifies canonical account and actor attribution, including the allowed handoff action.

B2B path: real Auth -> cookie/session -> profile -> account -> role -> application authorization -> provider provisioning/workspace -> service operation -> persistence -> browser handoff -> audit/event -> outcome.
OUTBOUND_TRANSPORT=MOCKED/NOT_SENT. The real flow exercises web handoff, not external WhatsApp delivery; the existing messaging regression uses mocks.

## Application Authorization vs Database RLS
Application proof uses actual Next APIs with real session cookies and current profile/membership decisions. Service-role storage access is not called RLS proof.

Authenticated PostgREST: A JWT -> A account = one row; A -> B = zero rows; B JWT -> B = one row; B -> A = zero rows. Foreign account updates return zero rows.
Provider/service/handoff/operational-command tables are intentionally server-mediated: authenticated direct reads, service insert and privileged operation RPC return SQLSTATE 42501, no data. These are ACL/revocation denials, not same-tenant direct-table RLS success. Account RLS is independently exercised.

## Migration Replay and Proven Repairs
Full clean command, always LOCAL:

```powershell
npx --yes supabase@2.113.0 db reset --local --no-seed
$sql = Get-Content supabase/ci/verify-schema.sql -Raw
$sql | docker exec -i supabase_db_wacrm psql -U postgres -d postgres -v ON_ERROR_STOP=1
```

All 60 repository migrations apply in filename order; command exit 0. Schema assertions PASS. Clean replay was repeated after the forward fix; no RLS policy removed or weakened.

New forward migration: supabase/migrations/20261006120000_whatsmedi_b2b_table_privileges.sql.
Fresh hardened local defaults left profiles/accounts inaccessible to API roles: real PostgREST returned 403/42501; local catalog showed service_role and authenticated lacked profile SELECT. Explicit grants now permit tenant resolution under existing RLS and server fixture/storage work. Service audit gets SELECT/INSERT, not UPDATE/DELETE; health events SELECT. Existing provider-table client revocations remain.

A rollback-only local legacy service probe produced SQLSTATE 23503 for foreign resource insertion, with no committed row. The existing API maps that class to HTTP 400. The forward operation wrapper now explicitly checks owned provider/clinic before insertion, returns generic 42501/403 and preserves all permission, entitlement, classification and replay checks. Synthetic foreign-service regression now requires 42501; real foreign create returns 403 with zero side effects.

The forward migration is applied only to local Docker/fixtures. It has NOT been applied to production. Existing application TS/TSX code was not changed in this batch; test configuration, fixture code, tests, runner, documentation and this SQL migration were changed. Existing unrelated dirty work was preserved.

## Failures Found During Preparation
Failures were not hidden:
- Nested npm CLI status invocation failed before fixtures; status is now passed in memory from the explicit local CLI call.
- Fresh profile PostgREST ACL failure: repaired by the forward migration.
- RLS probe initially selected nonexistent id fields on handoff/command tables; now selects account_id.
- Default global probe sign-out revoked browser sessions, producing 401; changed to scope local. Adding Origin was not the root cause.
- Staff signup probe omitted required channel and returned 400 before authorization; corrected valid input.
- Invalid handoff intentionally returns 403, not the harness's assumed 400; assertion aligned with the existing security contract.
- Partial public/Auth in-place clean restore failed on external dependencies of public.profiles; full in-place clean restore failed on an inherited constraint. Fresh database restore avoids destructive dependency teardown.
- First restored PostgREST probe ran before schema readiness. Final runner requires authenticated accounts limit=0 HTTP 200 before restored checks.

Interim runner failures are preparation failures, not silently excluded tests. The final complete runner exits 0 and records PASS.

## Local Backup / Recovery Rehearsal
Full local native pg_dump -> temporary secure-in-process/file artifact -> controlled synthetic source-name change -> restore into a fresh template0 database with original owners/ACLs -> schema and data assertions -> temporary local PostgREST -> real user-JWT boundary checks -> authorized B2B operation and denied foreign operation -> repair controlled source value from the recovered value.

Final artifact: 1,267,990 bytes; restore/check time 6,299.48ms; 5 Auth users and 30 pre-snapshot audit rows restored; repository schema assertions PASS. New B2B operation in recovered database succeeds; foreign operation HTTP 403 and zero rows. Own/foreign JWT GETs are both HTTP 200, with one/zero rows respectively.

Recovered Auth data is verified. JWTs for restored PostgREST checks are issued by the original local Auth service using the same synthetic identities; a separately restored Auth service is NOT claimed. The main real browser/session path was exercised before recovery and rechecked against the source after repairing the controlled change.

Temporary recovery database/container and dump are removed after verification; temporary application process is stopped. Local Supabase/Redis remain running. No production dump/restore occurred. This is database recovery rehearsal, not a deployed application binary rollback.

Local RPO is snapshot cutoff; timing above is restore/check time, not operational production RTO. Production RPO/RTO UNPROVEN.

Railway application rollback procedure, documented only: retain reviewed immutable previous artifact plus compatible schema; validate it in an isolated environment against a recovered database; select/redeploy that known-good Railway artifact only with separate approval, then check readiness and established owner/routes before traffic acceptance. Do not reverse production migrations blindly, use current synthetic artifacts against production, or perform destructive rollback for testing. No production rollback/redeploy executed.

## Final Regression
```powershell
npx vitest run --config vitest.gate7-safe.config.ts --reporter=json --outputFile=docs/gates/gate-7/gate7-final-tests-20261006.json
npm run typecheck
```

17 Vitest files: 155 PASS, 0 FAIL, 5 SKIPPED, 160 total. Separate real harness: 24 PASS runtime groups, exit 0. Do not present runtime groups as additional Vitest cases. B2B five-file regression now includes DOCTOR/CLINIC composition cases (38 passed); prior baseline was 36 with all seven composition cases excluded.

Five exact skipped cases in experience.test.ts, each JUSTIFIED (outside this focused DOCTOR/CLINIC B2B proof):
- composes HOSPITAL without inventing operational engines.
- composes DIAGNOSTIC_LAB without inventing operational engines.
- composes PHARMACY without inventing operational engines.
- composes HOMECARE without inventing operational engines.
- composes WELLNESS without inventing operational engines.

No skipped case is used to claim runtime coverage; no failure weakened or hidden. Full results: gate7-final-tests-20261006.json.
Typecheck exit 0. Final production-mode build exit 0, 80 static pages; synthetic process overrides used for URL/keys/encryption/Meta and localhost Redis. No production configuration file changed. Middleware/Edge deprecation warnings remain outside scope.

Minimum safety regression: runtime/deployment configuration, readiness failure, signatures, encryption, bounded retries, atomic mocked Redis counters/fail-closed, webhook replay/failure logging, concurrent action coalescing, authorization, handoff/replay and durable audit.
Small local SQL baseline: 128 reads and 64 duplicate provision commands with 8 callers; zero errors, one persisted command. Final p95 reads 28.83ms, duplicate calls 16.32ms. Artifact: gate7-local-capacity-recovery-20261006.json. Not HTTP/platform scale, sustained load or exhaustion certification.

## Production Smoke and Limits
Fresh read-only GET /api/health HTTP 200: database ok, Redis ok, Meta disabled. GET /login HTTP 200.
URL: https://wacrm-production-4ab2.up.railway.app.
Reuse established owner authorization, dashboard, login and nine-route evidence; no new production login/token creation.
Baseline Railway project nurturing-vibrancy / production / wacrm; deployed SHA 909c11762700b05e3824d0d014bf50a2c08fb849. No deployment or commit changed it.

The local working tree is not an immutable deployed artifact attestation. Git SHA contents do not include the new provider-experience module/forward migration; manually uploaded untracked content, if present, cannot be inferred from SHA metadata. The local SQL fix is not production-certified. Production parity therefore remains a separate HIGH blocker, not an invented production outage.

Prior read-only Supabase backup metadata GET returned 200, zero listed backups, PITR false. This does not exclude unknown external/manual/internal backups, but no retained recoverable production backup is evidenced. Local restore cannot substitute for production recoverability. Hosted restore=UNPROVEN.

## Only Remaining Blockers
1. CRITICAL: Verified retained recoverable production backup evidence.
2. HIGH: Reviewed production artifact/schema parity for the tested local source and new migration; no production rollout authorized.

APPROVAL_REQUIRED=Authorize creating and securely retaining a production backup for Supabase project tyaittqixrzufrqbppqb. Production rollout/schema changes would require separate approval afterward.

Optional POST-GATE-7 backlog: elaborate alerting/tracing/worker dashboards, sustained scale/exhaustion benchmarks and comprehensive hosted DR drills. They are not additional minimum closure blockers.

GATE_7_VERDICT=OPEN
GATE_8=NOT_STARTED
PRODUCTION_WRITES=0
DEPLOYMENTS=0
COMMITS=0
