# WPN private disclosure and stock persistence — review candidate
13 December 2026. Supersedes the new-slug assumption in registry-schema-review.md; the existing canonical pharmacy slug and QR identity remain authoritative. Not a migration.

## Hosted schema evidence
Read-only queries on WhatsMedi Preview Synthetic confirmed provider and activation tables, the (account_id, provider_id) composite foreign-key convention and one activation profile per account. No dedicated stock/disclosure table was found by public-schema name inspection. One profile per account does not prove one licensed premises per provider. Confirm premises cardinality before applying any schema. Existing activation constraints prohibit public listing and regulated services; do not relax them.

## Proposed private append-only versions
Each version stores a validated disclosure draft and the normalized stock snapshot, not patient invoices, prescriptions, private document storage keys or pharmacist photos. Reuse provider credential records for review; never trust client approval flags. The following candidate has no grants or executable API. Version allocation, idempotency replay and ownership must be enforced atomically by a reviewed server adapter. A repeated command with a different digest must be rejected. The digest must be computed on the server from canonical validated input. No new pharmacy or public slug is allocated.

```sql
create table public.wpn_disclosure_draft_versions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  provider_id uuid not null,
  version integer not null check (version > 0),
  command_key uuid not null,
  payload_digest text not null check (payload_digest ~ '^[a-f0-9]{64}$'),
  jurisdiction text not null check (jurisdiction = 'IN-UP'),
  category text not null check (category in ('retail','hospital_attached')),
  disclosure jsonb not null check (jsonb_typeof(disclosure) = 'object' and octet_length(disclosure::text) <= 64000),
  stock_rows jsonb not null check (jsonb_typeof(stock_rows) = 'array' and jsonb_array_length(stock_rows) <= 10000 and octet_length(stock_rows::text) <= 10000000),
  stock_observed_at timestamptz,
  created_at timestamptz not null default now(),
  check (jsonb_array_length(stock_rows) = 0 or stock_observed_at is not null),
  check (stock_observed_at is null or stock_observed_at <= created_at),
  unique(account_id, provider_id, version),
  unique(account_id, provider_id, command_key),
  foreign key(account_id, provider_id) references public.whatsmedi_providers(account_id,id)
);
alter table public.wpn_disclosure_draft_versions enable row level security;
alter table public.wpn_disclosure_draft_versions force row level security;
revoke all on public.wpn_disclosure_draft_versions from public, anon, authenticated, service_role;
```

## Required save and retrieve behavior
- Resolve actor, ownership and provider type through existing server authorization, never request-supplied IDs. Reject out-of-UP and paused or suspended providers. Hospital category needs an explicit supported activation mapping.
- Parse the profile with registry-draft validation and stock with stock-import; enforce request size, explicit observation timestamp and stock-only input. Reject unsupported fields and partial imports. Retain the validated snapshot, not original CSV, and never refresh observation time automatically.
- In one transaction: compare expected version, allocate version and record command key plus server digest. Duplicate identical command returns prior receipt; conflicting content or stale version is rejected. Do not overwrite reviewed evidence.
- Read back only the authorized account/provider version and return private no-store responses. No anonymous or direct-client grants. No route for this candidate until adapter and security review pass.
- Test constraints, duplicate versions/commands, concurrency, cross-tenant access, data minimization and exact readback. Approve migration only after schema cardinality, access boundary and regression checks. The SQL below is tested against synthetic fixtures only when CI executes it; no live application or database state has been changed.
