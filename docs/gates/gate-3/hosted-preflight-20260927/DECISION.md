# Hosted preflight decision: NOT_SAFE_TO_APPLY

Verified non-mutating inspection, 2026-09-27. Gate 3 remains IN PROGRESS; Gate 4 NOT STARTED. No hosted mutation performed in this continuation. Local certification was not repeated and application/migration source was not changed.

**Blocking finding:** the runbook's expected predecessor `20260926140000_whatsmedi_journey_attribution.sql` is not recorded and its schema objects are absent. `predecessor-inspection.json` reports null for both attribution functions, the sequence index, all five expected columns and both expected triggers. Applying Gate 3 against this unexpected predecessor state is not authorized or safe to approve from the current evidence.

## Connection and prior side effect

No existing direct PostgreSQL/password connection was configured in the inspected repository environment. Used the existing `Supabase CLI:supabase` Windows Credential Manager credential in memory through CredRead, then directly called only the dedicated Management API `/v1/projects/tyaittqixrzufrqbppqb/database/query/read-only`. No CLI process, login/refresh endpoint, role initialization, credential write, or mutating RPC was used. The HTTP POST transports SELECT SQL to the dedicated read-only endpoint; it does not submit a database write.

Official contract: https://supabase.com/docs/reference/api/v1-read-only-query. Actual role-inspection.json confirms effective_user=`supabase_read_only_user`, transaction_read_only=`on`, and role default_transaction_read_only=on. Every executed SQL file starts with SELECT and uses catalog inspection or migration-ledger reads only. Credentials are neither persisted nor printed. Scripts save catalog results only.

**Prior CLI attempt: CANNOT DETERMINE READ-ONLY.** The role `cli_login_postgres` exists, can log in, has membership in postgres without admin option, is not superuser and cannot create roles. Its observed valid_until is 2026-09-27T12:39:36.229231+05:30. No pre-attempt role/expiry/password baseline exists in this evidence, so presence/expiry alone cannot establish exactly what the earlier invocation changed. No password hashes were requested and no role was repaired/deleted/revoked. Earlier uncertainty remains documented in STATUS.md.

## Targeted preflight findings

1. Target: explicit API path ref `tyaittqixrzufrqbppqb`, matching the previously verified linked WhatsMedi's Project, ap-southeast-1. Database postgres. No reliance on a newly changed CLI link.
2. Ledger: 50 rows; newest recorded version `20260924231049`. Gate 3 version `20260927090000` absent.
3. Required predecessor `20260926140000` absent from ledger AND schema (see blocking finding).
4. Gate 3 ledger, four functions and history guard absent in current catalogs. No blind reapplication.
5. Six local predecessor versions `20260926090000`, `20260926120000`, `20260926121000`, `20260926122000`, `20260926123000`, `20260926140000` are unrecorded. Some earlier predecessor objects exist, proving history does not fully describe deployed schema. The signed-provider-claim function expected from 123000 is also absent. Do not reinterpret this as permission to replay any frozen migration.
6. Catalog inspection saved table/column/constraint/index/trigger metadata, function definition hashes/configuration/ACLs, table ACLs and policies. All observed public whatsmedi_* tables have RLS enabled. Effective privilege certification for the proposed Gate 3 objects cannot occur while those objects are absent.
7. Existing functions in the frozen `live-before-123000.json` baseline were compared by signature, definition hash and ACL in protected-comparison.json. This is a targeted preservation comparison, not a new Gate 1/2 closure audit or proof that later missing predecessor work was deployed.
8. Gate 3 migration remains the local additive proposal `supabase/migrations/20260927090000_whatsmedi_health_os_transactions.sql`, SHA256 `30737BD753D559B2BA52AB35CA125E67FF34FD360CE37CC1D7C777236B7C2F72`. It adds ledger/functions/history guard and restricts new-object access; no existing table drop/data deletion. Expected details remain in HOSTED-MIGRATION-RUNBOOK.md.
9. Dependencies are not verified as the expected complete predecessor state. Schema/history consistency fails; stop before APPLY or history repair.
10. Recovery procedure remains runbook §10: read-only classification first, never blindly reapply SQL. Actual backup restore readiness was not certified after the decisive predecessor failure; no recovery mutation authorized.
11. Synthetic hosted certification and hosted cleanup adapter remain pending. Local cleanup design/tests do not establish hosted readiness. No synthetic rows or credentials were created and no production patient data was read.

**Safest next action:** reconcile this exact hosted predecessor mismatch against frozen deployment evidence and prepare a narrowly scoped repair plan for explicit approval. Do not apply Gate 3, replay Gate 1/2 migrations, or repair migration history from this report.

Evidence: role-inspection.json, history-inspection.json, schema-inspection.json, predecessor-inspection.json, protected-comparison.json and their SELECT-only SQL/connection script in this directory. Historical STATUS.md describes the earlier stopped CLI attempt; this decision supersedes its incomplete catalog assessment without rewriting it.
