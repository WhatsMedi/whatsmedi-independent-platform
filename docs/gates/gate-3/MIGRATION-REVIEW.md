# Gate 3 local migration proposal — NOT APPLIED LIVE

Date: 2026-09-27. Gate 1 and Gate 2 are frozen. Gate 4 is not authorized.

File: `supabase/migrations/20260927090000_whatsmedi_health_os_transactions.sql`.

## Why it is required

The inherited repository performed separate fact, event, and audit writes and used a check-before-write replay lookup. That cannot prove atomic rollback or concurrent idempotency. The proposed RPCs authorize inside the transaction and commit the fact, immutable event, ingest record, and audit together. Canonical Gate 1/2 tables and domains are reused.

## Schema and permissions

- New table `whatsmedi_health_ingests`: `account_id`, `person_id`, `ingest_key`, `actor_id`, `payload`, `event_id`, `created_at`.
- Composite primary-key index `(account_id, person_id, ingest_key)`; scoped person/account foreign key, Auth actor foreign key, event foreign key, ingest-key length check. No additional indexes or columns on canonical tables.
- RLS enabled on the ledger. No public/anon/authenticated table permissions or policies. Service role gets SELECT only; writes occur through SECURITY DEFINER functions.
- New functions: `whatsmedi_health_os_guard`, `whatsmedi_health_os_snapshot`, `whatsmedi_health_os_record`, `whatsmedi_health_os_immutable_event`.
- Public, anonymous, and authenticated execution revoked. Only snapshot and record RPCs are granted to service role. The application additionally requires a genuine existing account-authorization capability; database functions recheck current membership, clinical permission, active person/account mapping, and active provider-specific care-coordination consent.
- Explicit restricted search paths. Caller timestamps never determine consent validity. Scoped advisory lock plus ledger key makes replay durable and transactional.
- New trigger `whatsmedi_health_os_history_guard` protects UPDATE/DELETE of health events with `metadata.gate = '3'`. Other events retain their existing behavior. This also deliberately prevents ordinary deletion of these events during retention/cleanup: any future retention process needs explicit review. Privileged database administrators remain outside the application authorization boundary.
- No Gate 1/2 migration replay, function replacement, table duplication, or policy weakening.

## Verified locally

The migration applied successfully to disposable on-disk PostgreSQL (PGlite) built from existing canonical migration fixtures. Tests proved creation/read-back of six fact domains, database reopen, concurrent replay, conflicts, terminal/history guards, event/audit failure rollback, RLS enabled, anonymous RPC denial, application and database authorization, consent revocation/expiry, and canonical journey projections.

No live project schema, policies, migration history, or data were changed. Local PGlite is not proof of hosted Supabase deployment, PostgREST schema-cache readiness, or production concurrency.

## Proposed command — NOT EXECUTED

After separate authorization and a fresh read-only verification of the target project, migration ledger, required tables/functions, RLS, and protected contracts:

```powershell
& 'C:/Users/pc/AppData/Local/npm-cache/_npx/aa8e5c70f9d8d161/node_modules/@supabase/cli-windows-x64/bin/supabase.exe' db query --project-ref tyaittqixrzufrqbppqb --file 'supabase/migrations/20260927090000_whatsmedi_health_os_transactions.sql'
```

The explicit project reference prevents accidental reliance on a changed link. CLI v2.117.0 help confirms these flags. This command applies only the named SQL file; it does **not** register a Supabase migration-history entry. Recording the verified migration in the migration ledger must be included in the separately approved deployment procedure, followed by read-back and hosted acceptance tests. Do not use a broad `db push` while unrelated pending migrations exist. Do not run the command from this document without that authorization.
