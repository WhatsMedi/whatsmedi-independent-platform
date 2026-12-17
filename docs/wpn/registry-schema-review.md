# WPN registry — schema review candidate (not a migration)

Source alignment: existing account authorization resolves membership from profiles; provider-experience context returns providerId, accountId, providerType and permissions. Both connected WhatsMedi Supabase projects were reported inactive; metadata retrieval for the synthetic preview failed. The checked-in migrations now establish the canonical composite provider foreign key: public.whatsmedi_providers(account_id,id), as used in 20261015130000_whatsmedi_universal_provider_activation.sql and 20261105050000_whatsmedi_provider_category_prerequisites.sql. Hosted schema parity and licensed-premises cardinality remain unverified. Do not apply this SQL or enable public endpoints.

Proposed additive extension, not a duplicate provider registry:

```sql
-- Review only. Composite FK verified in source migrations, not hosted runtime.
create table public.wpn_pharmacy_drafts (
  draft_id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  provider_id uuid not null,
  public_slug text generated always as ('ph-' || replace(draft_id::text, '-', '')) stored unique,
  legal_name text not null check (char_length(btrim(legal_name)) between 1 and 200),
  category text not null check (category in ('retail','hospital_attached')),
  premises_address text not null check (char_length(btrim(premises_address)) between 1 and 500),
  district text not null check (char_length(btrim(district)) between 1 and 100),
  pin_code text not null check (pin_code ~ '^[1-9][0-9]{5}$'),
  jurisdiction text not null default 'IN-UP' check (jurisdiction = 'IN-UP'),
  created_at timestamptz not null default now(),
  unique (account_id, provider_id),
  foreign key (account_id, provider_id) references public.whatsmedi_providers(account_id, id)
);
alter table public.wpn_pharmacy_drafts enable row level security;
alter table public.wpn_pharmacy_drafts force row level security;
revoke all on public.wpn_pharmacy_drafts from public, anon, authenticated, service_role;
-- Intentionally no grants, policies, RPCs or public views at this stage.
```

Before migration: confirm whether one provider identity represents one licensed premises; if not, use the canonical premises identifier instead. Verify composite FK against the runtime and add provider ownership constraints; define transfer, duplicate licence and idempotency semantics. Confirm district/PIN against official jurisdiction data (syntax alone is insufficient). Generate migration with the existing Supabase workflow after isolated schema testing.

Future registration: authenticated operator → canonical account membership → provider-specific authorization + pharmacy category → validate body allowlist → transactionally create or return existing draft → server-owned ID/slug → private draft. Never accept account/provider IDs, verified status, public slug or approval evidence from user input. No anonymous access or medicine transaction functions.

Acceptance: synthetic SQL constraints and RLS deny tests, cross-account/provider access tests, concurrent duplicate requests, existing offline suite/build, and explicit review of the regulatory publication gate. Credential documents, review status and public snapshots are separate future tables; do not store them in this draft table. No public route or registration endpoint implemented.
