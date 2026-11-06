# MCG-003 governed action proposal migration manifest

- Migration: `supabase/migrations/20261103153000_governed_ai_action_proposals.sql`
- SHA-256: `199A721B50D4CFDDCEA0E8CC2C165FA3BC8AF889A76DAF5C243777083E10B24E`
- Scope: local disposable PGlite verification only. It has **not** been applied to any hosted database.

## Affected objects

- Tables: `public.whatsmedi_ai_action_proposals`, `public.whatsmedi_ai_action_proposal_audit`
- Indexes: review-queue, person lookup, and proposal-audit lookup indexes defined in the migration.
- Functions: `whatsmedi_action_proposal_require`, `whatsmedi_action_proposal_json`, `whatsmedi_action_proposal_append_audit`, `whatsmedi_action_proposal_expire_or_revoke`, and the six `whatsmedi_*_action_proposal` RPCs.
- Existing dependency: `public.whatsmedi_ai_audit` receives metadata-only lineage records. No Health OS, CRM, or action-execution table is written by this migration.

## Security controls validated locally

- RLS is enabled on both new tables; `PUBLIC`, `anon`, and `authenticated` have no table or RPC execution grant.
- Only `service_role` receives the six public RPC grants. Internal helpers have no public execution grant.
- Every `SECURITY DEFINER` function fixes `search_path` to `pg_catalog, public, pg_temp`.
- RPCs bind proposal account, actor, and person to parameters checked against `profiles`, active person membership, and active `care_coordination` authorization.
- A proposer cannot self-review; a proposal cannot transition to an outcome unless independently approved. `executed` records a supplied external authority reference only and does not call an executor.
- Proposal text/payload is reduced to SHA-256 digests before durable storage and audit.

## Local preflight evidence

- `npm test -- src/whatsmedi/medcaregpt/proposal-lifecycle.test.ts`: 4/4 passed against disposable PGlite.
- Focused authorization regression suite: 23/23 passed across 3 files.
- TypeScript, changed-file ESLint, `git diff --check`, and `npm run build` exited 0.

## Required remote-release approval and checks

Founder/database approval is required before applying this checksum to any remote project. Before approval, compare the target schema for the five existing dependencies: `accounts`, `profiles`, `whatsmedi_person_accounts`, `whatsmedi_person_authorizations`, and `whatsmedi_ai_audit`. After a founder-authorized application, verify migration history; table RLS; no `PUBLIC`, `anon`, or `authenticated` execution on proposal RPCs; service-role-only grants; and the object list above. Recovery is forward-only: revoke the six service-role grants to disable the boundary while preserving audit evidence; do not delete proposal or audit records.
