# Gate 7 Local Release Candidate Certification

Release identifier: gate7-rc-20261006. Branch: codex/gate7-rc-20261006.
The exact immutable commit is the commit referenced by that release tag; its SHA is recorded in the original workspace's final evidence after freezing to avoid a self-referential commit document.

SOURCE_MANIFEST=1ad28e18b8e0728812cf70e9bbf09771809840e79e38255ea363adc43ddbc12b
MIGRATION_MANIFEST=43fc1bb626817c750a99553447d713d1333a03fbc706e03672cd37843572b07c

Manifest files: candidate-source-manifest-20261006.json (643 source/build/config/proof files outside docs and migrations) and candidate-migration-manifest-20261006.json (60 canonical migrations). Both record raw SHA256 plus Git-normalized blob identities. Sanitized evidence is committed alongside them; its contents are not included in the source aggregate to avoid self-reference.

## Assembly

Tracked baseline 909c11762700b05e3824d0d014bf50a2c08fb849 plus the documented 11 required modifications, 21 required app/helper files, selected proof dependencies, all 60 migrations and production guard. Unrelated developer changes were not copied or reverted. Excluded mixed webhook Gate 4/5 import/branch and its single feature-specific test/mock. Existing B2B and generic webhook security/idempotency assertions were retained. Baseline unrelated provider patient/health/product code remains unchanged. Automatically rewritten AGENTS.md wording was restored to this candidate's tracked baseline; its Next.js instruction block remains present.

Installed the locked 690 dependencies from cache using npm ci --offline --ignore-scripts --no-audit --no-fund. No lock regeneration, remote infrastructure setup or production environment file was used.

The real integration harness uses unique synthetic fixture identities and account-scoped service read-back. It preserves previous local fixtures and requires the restored Auth-user count to equal the source count plus exactly five newly created users. No assertion was weakened to accept a cross-tenant result or unexpected error.

## Known-Unit Rehearsal

scripts/gate7/rehearse-known-units.ps1 reconstructs only the three known gaps inside one transaction in supabase_db_wacrm, applies the three candidate units, asserts all 14 objects, unchanged table RLS flags, service-only signed-claim grants and fail-closed unauthorized calls, then rolls everything back. Loopback production guard precedes database work; lock timeout 5s, statement timeout 30s. No original production migration, local full-chain replay or migration-history repair was executed.

RECONCILIATION_20260926123000=PASS_LOCAL
RECONCILIATION_20260926140000=PASS_LOCAL
RECONCILIATION_20261006120000=PASS_LOCAL

All failures: first rehearsal attempt stopped because PowerShell treated a harmless PostgreSQL NOTICE from DROP TRIGGER IF EXISTS as terminating. The transaction disconnected/rolled back. Setting local client_min_messages=warning corrected notice handling; the second attempt passed. No new schema issue or broadened reconciliation unit was introduced. No certification suite failed or was rerun.

## One Final Certification

- Vitest: 17 files, 154 PASS, 0 FAIL, 5 justified specialty skips, 159 total. candidate-final-tests-20261006.json.
- The count is one lower than the dirty-tree 155 baseline because the out-of-scope Gate 4 webhook feature and its test were explicitly excluded, not because any B2B/security test was disabled or weakened.
- B2B/Auth/authorization/role/provider/handoff/audit regression remains included; 38 tests in the five B2B suites.
- Real integration: 24 PASS check groups, exit 0; real login cookies, distinct tenant identity, browser workspace/service/handoff, bidirectional application denial, authenticated PostgREST RLS, server-mediated access denial, roles/revocation/entitlement/malformed failures and persistent canonical audit attribution. gate7-real-local-proof-20261006.json.
- Existing harness local-only recovery checks also passed against a fresh restored database with exact source counts and real local JWT RLS; temporary dump/database/container removed. No production backup or restored Auth-service startup is claimed.
- Typecheck: npm run typecheck exit 0.
- Production build: npm run build exit 0, 68 static pages. Synthetic process overrides only, localhost Redis. Middleware/Edge and module-typing warnings are retained, not treated as functional failures.
- External WhatsApp transport remains MOCKED; no external message or recovery email was sent.

Staged diff whitespace check reports pre-existing extra EOF blank lines in the canonical 20260926120000 and 20260926121000 migrations. These are preserved deliberately rather than rewriting historical migration bytes after certification. This is a recorded whitespace waiver, not a test/build failure or schema defect.

## Boundaries

This is a certified local candidate, not proof it is deployed. No production metadata or data read was needed in this batch. Production backup/recovery evidence, approved known-unit schema/history reconciliation, exact-artifact deployment and final read-only parity/production smoke remain pending.

READY_FOR_PRODUCTION=NO
PRODUCTION_WRITES=0
DEPLOYMENTS=0
GATE_7_VERDICT=OPEN
GATE_8=NOT_STARTED
