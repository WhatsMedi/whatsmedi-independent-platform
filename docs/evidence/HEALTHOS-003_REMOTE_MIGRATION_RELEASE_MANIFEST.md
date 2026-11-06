# Health OS remote migration release manifest

Status: **APPLIED AND READ-ONLY VERIFIED**

Generated from a read-only preflight of Supabase project `kcwfjvyjpypysxqznqnc` on 2026-11-03 and updated with the authorised execution record below.

## Immutable input

| Field | Value |
| --- | --- |
| Target project | `kcwfjvyjpypysxqznqnc` |
| Migration | `supabase/migrations/20261103112247_health_os_reconciliation.sql` |
| SHA-256 | `7604731F618CB0E0CF9A1C50280E5708164E729A863966EAF3F6F8E7A2689D72` |
| Canonical worktree | `C:\Users\pc\Documents\ChatGPT\WhatsMedi\whatsmedi-independent-platform` |
| Canonical HEAD before this uncommitted release slice | `9aa61e782bf41e38e019c4a3219982e358a9582a` |
| Remote migration ID | `20261103121307` |
| Remote migration name | `20261103112247_health_os_reconciliation` |
| Remote DDL/data writes performed for this manifest | One authorised schema migration; no synthetic or production data DML performed by this execution |

Only the exact path and checksum above may be submitted for approval. A changed checksum requires a new manifest and preflight.

## DDL and privilege impact

The migration is one explicit `BEGIN`/`COMMIT` transaction. It contains no `DROP`, `DELETE`, `TRUNCATE`, `CASCADE`, column removal, type rewrite, or data rewrite.

| Operation | Objects | Impact |
| --- | --- | --- |
| Create or replace authority function | `public.whatsmedi_require_permission(uuid,uuid,text)` | New on the target today; validates the existing operator boundary, rejects null/unknown permissions, preserves non-clinical operator policy, and requires owner/admin for clinical read/write. |
| Create ledger | `public.whatsmedi_health_ingests` | New RLS-enabled idempotency ledger with account/person/key primary key and foreign keys to `auth.users`, health events, and account-person ownership. |
| Create protected RPCs | `public.whatsmedi_health_os_guard`, `public.whatsmedi_health_os_snapshot`, `public.whatsmedi_health_os_record` | New `SECURITY DEFINER` functions with fixed `pg_catalog,pg_temp` search paths. |
| Create append-only protection | `public.whatsmedi_health_os_immutable_event`, `whatsmedi_health_os_history_guard` | Prevents update/delete of Gate 3 health events. |
| Restrict privileges | Ingest table and Health OS functions | Revokes public/anon/authenticated execution and direct writes. Grants only service-role execution of `require_permission`, snapshot, and record; service role receives read-only ledger access. |
| Refresh API schema | `notify pgrst,'reload schema'` | Makes the new RPC signatures visible to PostgREST after commit. |

## Read-only target preflight

Passed against `kcwfjvyjpypysxqznqnc`:

- Historical migration versions `20260926121000` and `20260927090000`, and this migration version, are absent from `supabase_migrations.schema_migrations`.
- `whatsmedi_health_ingests`, all three Health OS RPCs, and the history trigger are absent, so target-name collision risk is fail-closed rather than silently replaced.
- All required health fact, event, account-person, consent, audit, journey, task, appointment, follow-up, and outcome tables exist.
- Every column referenced by the migration exists; no required column is missing.
- `public.whatsmedi_health_source`, `gen_random_uuid()`, `hashtextextended(text,bigint)`, and `service_role` exist. The supported source enum values include `self_reported`.
- The installed `public.whatsmedi_require_operator(uuid,uuid,boolean)` is `SECURITY DEFINER`, fixes its search path, is executable only by `postgres` and `service_role`, verifies `auth.role() = 'service_role'`, and scopes the actor to the account.

## Security decision

The migration is approved for founder review with these enforced properties:

1. All new privileged Health OS functions use a fixed search path and fully-qualified application relations. Dynamic SQL table names come only from fixed internal allowlists.
2. New functions are not callable by `anon` or `authenticated`; the local privilege test proves only `service_role` can execute record, snapshot, and `require_permission`. The guard remains non-callable directly.
3. The ledger has RLS enabled and direct insert/update/delete grants are revoked from every application role, including `service_role`; writes occur only inside the protected record RPC.
4. The API route obtains account/actor from authenticated server authority, rejects a client-supplied mismatched account, and the adapter passes those branded values to the RPC. Client-supplied actor and tenant values are not trusted.
5. The guard requires an active account-person relation plus active provider-specific `care_coordination` consent for that exact actor, with grant time and expiry rechecked for every read, write, and replay.
6. Clinical access is intentionally narrower than the existing generic operator policy: only owner/admin roles satisfy clinical read/write until an independently authorised staff-role contract exists.
7. The historical WACRM contact-mapping lookup is not carried into the snapshot; tasks are derived from canonical journey ownership.

The current project has pre-existing Supabase advisor findings (46 RLS-without-policy informational findings, six mutable-search-path warnings, and 17 public security-definer warnings). They are outside this migration. This migration introduces an expected RLS-without-policy informational finding for `whatsmedi_health_ingests`, but its explicit grant model is deny-by-default and no public policy or public privilege is added.

## Local certification

| Check | Result |
| --- | --- |
| Isolated PGlite migration + API route + Health OS transaction suite | `44/44` passed, exit `0` |
| Coverage | server authentication/account binding; permission; consent; durable health fact/event/ingest/audit; authorised snapshot; restart replay; payload conflict; cross-account/person denial; revoked/expired/narrow consent denial; RLS and grants |
| Null permission regression | Passed: direct `whatsmedi_require_permission(..., null)` fails with `42501` |
| TypeScript | `npm run typecheck` exit `0` |
| Diff validity | `git diff --check` exit `0` |
| Production build | `npm run build` exit `0`; all 166 static pages generated |

The isolated database is the existing PGlite/PostgreSQL-compatible fixture. It uses synthetic identities and makes no cloud write.

## Approval-time preflight commands

Run these read-only checks immediately before any apply; their expected results are shown in comments.

```sql
-- Expected: no rows. A row means stop for drift review.
select version
from supabase_migrations.schema_migrations
where version in ('20260926121000', '20260927090000', '20261103112247');

-- Expected: all false, proving no name collision.
select
  to_regclass('public.whatsmedi_health_ingests') is not null as ingest_exists,
  to_regprocedure('public.whatsmedi_require_permission(uuid,uuid,text)') is not null as permission_exists,
  to_regprocedure('public.whatsmedi_health_os_snapshot(uuid,uuid,uuid,text)') is not null as snapshot_exists,
  to_regprocedure('public.whatsmedi_health_os_record(uuid,uuid,jsonb)') is not null as record_exists;

-- Expected: the current three-argument, service-role-only authority function.
select pg_get_functiondef('public.whatsmedi_require_operator(uuid,uuid,boolean)'::regprocedure);
```

## Post-application verification commands

These are read-only and may be run after application without creating data.

```sql
select version
from supabase_migrations.schema_migrations
where version = '20261103112247';

select
  c.relrowsecurity as ingests_rls,
  has_function_privilege('anon', 'public.whatsmedi_health_os_record(uuid,uuid,jsonb)', 'execute') as anon_record,
  has_function_privilege('authenticated', 'public.whatsmedi_health_os_snapshot(uuid,uuid,uuid,text)', 'execute') as authenticated_snapshot,
  has_function_privilege('service_role', 'public.whatsmedi_health_os_record(uuid,uuid,jsonb)', 'execute') as service_record,
  has_function_privilege('service_role', 'public.whatsmedi_health_os_snapshot(uuid,uuid,uuid,text)', 'execute') as service_snapshot
from pg_class c
where c.oid = 'public.whatsmedi_health_ingests'::regclass;

select p.oid::regprocedure, p.prosecdef, p.proconfig
from pg_proc p
where p.oid in (
  'public.whatsmedi_require_permission(uuid,uuid,text)'::regprocedure,
  'public.whatsmedi_health_os_guard(uuid,uuid,uuid,text,boolean)'::regprocedure,
  'public.whatsmedi_health_os_snapshot(uuid,uuid,uuid,text)'::regprocedure,
  'public.whatsmedi_health_os_record(uuid,uuid,jsonb)'::regprocedure
)
order by p.oid::regprocedure::text;
```

Expected: `ingests_rls=true`, both public-role booleans `false`, both service-role booleans `true`, and every listed function has `prosecdef=true` with `search_path=pg_catalog, pg_temp`.

A post-apply synthetic write/read test requires a separately approved, disposable test account/person/consent. It is deliberately not included in this manifest because it would write remote data.

## Recovery

- Before commit, any migration error rolls back the complete transaction.
- After commit, do not drop the ledger, events, or audit rows. If the Health OS feature must be contained, disable the application route/feature access and submit a separately authorised forward-only compensating migration that revokes service-role execution from the three public RPCs. Preserve audit evidence and investigate before any future change.

## Required founder approvals

1. Approve application of the exact path and SHA-256 above to project `kcwfjvyjpypysxqznqnc`.
2. Confirm that `service_role` remains server-only and is not exposed in any browser environment.
3. Accept the interim owner/admin-only clinical permission policy, or provide an authorised staff-role permission contract.
4. Authorise a disposable synthetic remote account/person/consent for post-apply write/read verification, if remote functional certification is required.

## Execution record

The exact approved SQL was applied once through the authenticated Supabase migration mechanism. Post-apply read-only verification confirmed:

- The canonical file retains SHA-256 `7604731F618CB0E0CF9A1C50280E5708164E729A863966EAF3F6F8E7A2689D72`. The migration service recorded the same SQL content with a transport-added terminal CRLF; whitespace-trimmed SHA-256 is `E905A2B86280482EFEE3DA0F5B5D18EB962021BFE96CF76B238D091824715904` in both the canonical file and recorded statement.
- `public.whatsmedi_health_ingests` exists with RLS enabled, composite primary key `(account_id, person_id, ingest_key)`, no anon/authenticated/service-role direct inserts, and service-role read access only.
- `public.whatsmedi_require_permission`, `public.whatsmedi_health_os_guard`, `public.whatsmedi_health_os_snapshot`, and `public.whatsmedi_health_os_record` all have `SECURITY DEFINER`, `search_path=pg_catalog, pg_temp`, no PUBLIC/anon/authenticated execute grant, and service-role execution.
- `whatsmedi_health_os_history_guard` exists and is enabled on `public.whatsmedi_health_events`.
- Historical versions `20260926121000` and `20260927090000` remain unapplied.
- The existing source guard for client credential exposure passed: `src/whatsmedi/build-control/gate6.test.ts`, 3/3 tests, exit `0`.

## HealthOS-005 application HTTP gate

Status: **BLOCKED before any remote data write**.

- The existing application was started locally against `.env.local` on port 3210. A real unauthenticated `GET /api/v1/health-os?personId=00000000-0000-0000-0000-000000000000` returned HTTP `401`, `Cache-Control: no-store`, and the route's `unauthorized` response. The local server was then stopped and its temporary log removed.
- The configured environment contains only the normal server connection keys; it contains no approved synthetic password, session cookie, access token, or `GATE6_HOSTED=1` fixture control. No credential value was read or logged.
- A read-only aggregate check confirms synthetic fixtures exist remotely, but does not supply authenticated session material. The prior certification's revoked/expired consent cannot be reactivated or reused.
- No user, session, consent, health fact, audit, API key, or other remote row was created, modified, or deleted for this gate.

The remaining prerequisite is an approved active synthetic owner/admin session credential for the existing bounded fixture, or explicit founder authorisation to provision one bounded fixture and retire it afterwards. Without one, authenticated HTTP persistence/readback must not be bypassed with direct RPC or a service-role request.
