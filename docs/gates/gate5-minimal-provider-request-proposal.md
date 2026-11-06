# Gate 5 minimal provider-request migration proposal

Status: **application-ready proposal; not applied to Supabase**.

## Scope

This proposal is limited to the first synthetic seeker → provider acceptance
journey. It is additive and must be applied only to the development project
`kcwfjvyjpypysxqznqnc` after Supabase safety review. No production schema or
data is in scope.

## Existing migration reviewed

`supabase/migrations/20261003120000_whatsmedi_gate5_supply.sql` creates the
four Gate 5 tables and server RPCs, but its single-column relationships do not
prove account consistency (for example, a slot can be referenced through a
service from another account). It also assumes the Gate 1 identity mapping and
the operational spine are already present. The hosted migration was rejected
by the safety gate, so this proposal does not alter migration history or bypass
that rejection.

## Minimal additive correction

Before applying Gate 5, verify the following existing prerequisites:

1. `accounts`, `contacts`, `auth.users`, `whatsmedi_persons`,
   `whatsmedi_person_accounts`, `whatsmedi_person_authorizations`,
   `whatsmedi_providers`, `whatsmedi_services`, `whatsmedi_appointments`,
   `whatsmedi_follow_ups`, `whatsmedi_action_executions`,
   `whatsmedi_operational_commands`, and `whatsmedi_health_events` exist.
2. The WhatsMedi-owned `whatsmedi_contact_mappings` table exists and has an
   active mapping for each request contact. Historical bridge rows may remain
   for provenance, but Gate 5 RPCs must read the owned mapping only.
3. Every service, provider, slot, match and request uses one `account_id`.

The reviewed SQL diff is:

```sql
-- Add only after the prerequisites above pass.
alter table public.whatsmedi_supply_slots
  add constraint supply_slot_account_service_fk
  foreign key (account_id, service_id)
  references public.whatsmedi_services(account_id, id);

alter table public.whatsmedi_marketplace_offerings
  add constraint offering_account_service_fk
  foreign key (account_id, service_id)
  references public.whatsmedi_services(account_id, id);

alter table public.whatsmedi_marketplace_matches
  add constraint match_account_person_fk
  foreign key (account_id, person_id)
  references public.whatsmedi_person_accounts(account_id, person_id);

alter table public.whatsmedi_provider_requests
  add constraint request_account_person_fk
  foreign key (account_id, person_id)
  references public.whatsmedi_person_accounts(account_id, person_id),
  add constraint request_account_provider_fk
  foreign key (account_id, provider_id)
  references public.whatsmedi_providers(account_id, id);

create unique index if not exists provider_request_account_key
  on public.whatsmedi_provider_requests(account_id, id);
```

If the deployed Gate 5 table definitions do not yet contain `account_id` on
slots or offerings, stop and submit a reviewed replacement migration rather
than adding unvalidated columns in place. The replacement must create those
columns before the composite constraints and must not drop or rewrite rows.

The provider decision RPC must additionally assert
`r.account_id = p_account` immediately after loading the request, before any
provider ownership lookup. Existing ownership, active consent, version,
transition, evidence and idempotency checks remain unchanged.

## Privilege and RLS analysis

- Tables remain `ENABLE ROW LEVEL SECURITY`; no `anon` or `authenticated`
  table writes are granted.
- Client routes call server-side `requireOperator`; the RPC requires
  `auth.role() = 'service_role'` and independently verifies actor membership,
  provider ownership, account, active consent and request state.
- `whatsmedi_provider_inbox` is read-only and returns only completed governed
  requests for the owned provider and account.
- `whatsmedi_provider_decide` accepts only `reserved → accepted|rejected|
  cancelled|failed` and `accepted → completed|cancelled|failed`; stale
  versions and idempotency conflicts are rejected.
- No service-role key is sent to browser code. No unrestricted action endpoint
  is introduced.

## Application gate

Do **not** run this proposal against the hosted project yet. The current task
stops at the Supabase safety gate because the original migration was rejected
and the hosted table shape must be inspected before choosing an additive patch
versus a clean, non-destructive replacement migration. The local PGlite
fixture now exercises the owned mapping, auth actor FK and the complete Gate 5
RPC contract.
