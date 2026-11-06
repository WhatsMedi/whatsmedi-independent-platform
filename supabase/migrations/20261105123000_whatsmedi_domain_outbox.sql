-- Generic healthcare/business domain outbox. Local/PGlite only until separately approved.
begin;
create table if not exists public.whatsmedi_domain_outbox (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.accounts(id),
  aggregate_type text not null,
  aggregate_id uuid not null,
  event_type text not null,
  event_version integer not null default 1,
  payload_json jsonb not null,
  correlation_id text,
  causation_id text,
  idempotency_key text not null,
  occurred_at timestamptz not null default now(),
  available_at timestamptz not null default now(),
  status text not null default 'PENDING' check (status in ('PENDING','PROCESSING','COMPLETED','FAILED')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  last_error text,
  lease_owner text,
  lease_expires_at timestamptz,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(tenant_id,event_type,idempotency_key)
);
create index if not exists whatsmedi_domain_outbox_claim on public.whatsmedi_domain_outbox(status, available_at);
create index if not exists whatsmedi_domain_outbox_aggregate on public.whatsmedi_domain_outbox(tenant_id, aggregate_type, aggregate_id);
create index if not exists whatsmedi_domain_outbox_event on public.whatsmedi_domain_outbox(event_type, status);
commit;
