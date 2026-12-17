# WPN preview P0 access hardening — 2026-12-13

Scope: existing WhatsMedi Preview Synthetic project only. No production migration, no change to public website, no real pharmacy data and no commerce activation.

Hosted migration: `20261213110407 / wpn_preview_critical_access_hardening`.

## Applied SQL (evidence copy; not a new automatic migration)

```sql
alter table public.whatsmedi_release_gate_definitions enable row level security;
alter table public.whatsmedi_release_gate_definitions force row level security;
revoke all privileges on table public.whatsmedi_release_gate_definitions from public, anon, authenticated;
revoke execute on function public.wm_bridge_customer_person(uuid,uuid) from public, anon, authenticated;
grant execute on function public.wm_bridge_customer_person(uuid,uuid) to service_role;
revoke all privileges on table public.whatsmedi_provider_credentials, public.whatsmedi_provider_credential_documents from public, anon, authenticated;
```

## Evidence

- Before: eight release-gate definitions, RLS disabled, anon/authenticated direct grants; legacy identity helper was executable by anon/authenticated; credential tables had RLS but no client policies and redundant grants.
- After: release-gate RLS enabled and forced; neither browser role has SELECT/INSERT/UPDATE/DELETE grants on the three restricted tables; service_role retains SELECT.
- Legacy resolver execute denied to both browser roles and retained for service_role.
- Hosted role-switch test: both anon and authenticated denied release-gate reads, no-op writes, identity helper invocation, credential reads and document reads (10/10 checks). No rows changed by the tests.
- Hosted service-role snapshot test with simulated service JWT claims: eight gates returned, gateSetComplete=true, launchReady=false.
- Security advisor no longer reports rls_disabled_in_public. Other warnings remain, including executable definer functions, mutable search path and password protection.
- CI at 86477981e974d6b676c94ad885bbf023a1cb8ea4: lint, typecheck, WPN integration, offline regression and build passed; full platform regression and master website boundary failed. See https://github.com/WhatsMedi/whatsmedi-independent-platform/actions/runs/49100135980.

## Outstanding

This is not full E2E security certification. Audit remaining executable functions and the existing broad storage.objects policy before enabling credential upload. Reconcile legacy customer identity contracts without enabling regulated transactions. Reproduce migrations in the canonical release process after dependency review. GitHub–Vercel authorization and live browser acceptance remain blocked. Do not promote to production or enable real data on the basis of this evidence.
