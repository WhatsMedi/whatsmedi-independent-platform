# Approval required — exact hosted migration

**Source of requirement:** Section L of the user's current execution command: “STOP AND REQUEST EXPLICIT APPROVAL before: applying a NEW migration to hosted/live Supabase.”

- **Exact operation:** Apply only `supabase/migrations/20261007170000_whatsmedi_pharmacy_gate1.sql`, transactionally, after a read-only dependency/current-state preflight establishes it is not already applied and the required existing canonical schema is compatible. Record this new migration version with the actual executed SQL using the normal migration mechanism; never repair/replay unrelated migration history.
- **Target environment:** Configured hosted **production** Supabase project `tyaittqixrzufrqbppqb` (`tyaittqixrzufrqbppqb.supabase.co`). Host confirmed from non-secret local configuration; no production records fetched.
- **Reason:** The persistent Pharmacy command service depends on this new schema. Current application configuration is hosted, and the local Docker/Supabase daemon is unavailable. No local-domain proof is presented as an installed hosted schema.
- **Objects affected:** 14 new Pharmacy extension tables, 1 Partner ID sequence, 7 new functions, associated constraints/indexes/RLS policies/grants, and this one new migration-history version. Existing canonical functions/tables are referenced, not recreated or replaced; no existing customer/provider/clinical rows are updated or seeded.
- **Destructive?** **NO.** No DROP/TRUNCATE/DELETE/backfill, replacement of existing functions, pre-existing RLS/grant changes, real transaction or message.
- **Rollback/recovery:** Before commit, PostgreSQL transaction rollback restores the prior schema on error. After commit, pause use of the new Pharmacy service and revoke its three public server RPC execution grants if necessary; retain objects/data for diagnosis. Any destructive down migration or production restore needs separate approval. Existing WACRM paths are unchanged.
- **Evidence completed before operation:** Migration artifact + SHA256 in results; persistent golden loop including second order; independent-process read-back; bidirectional and intra-account/customer RLS tests; pharmacist/consent/compliance negative tests; rollback/replay/version tests; existing foundation/prior-Gate regressions; typecheck, targeted lint, formatting and production build.
- **Next proof after approval:** Read-only hosted schema/RLS/ACL/history verification against the exact migration; then continue Gate 2 development. Synthetic/real production data writes, real messages, deployment and healthcare pilot actions remain separately approval-bound.

Approval for this schema-only operation does not approve production fixture creation or clinical transactions.
