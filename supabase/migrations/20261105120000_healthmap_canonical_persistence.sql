-- Local/forward-only foundation for canonical Hyperlocal persistence.
-- Remote application requires a separate explicit authorization gate.
begin;

create table if not exists public.whatsmedi_provider_service_areas (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  provider_id uuid not null references public.whatsmedi_providers(id),
  service_category text not null,
  service_code text,
  coverage_mode text not null check (coverage_mode in ('RADIUS','LOCALITIES','PINCODES','ZONE','FACILITY_ONLY')),
  origin_location_ref text,
  radius_km numeric(6,2) check (radius_km is null or (radius_km > 0 and radius_km <= 500)),
  geography_scope jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  effective_from timestamptz not null default now(),
  effective_until timestamptz,
  source text not null,
  provenance_ref text not null,
  created_by uuid not null references auth.users(id),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(account_id, id),
  foreign key(account_id, provider_id) references public.whatsmedi_providers(account_id, id),
  check (coverage_mode <> 'RADIUS' or (origin_location_ref is not null and radius_km is not null))
);
create index if not exists whatsmedi_provider_service_areas_active on public.whatsmedi_provider_service_areas(provider_id, active);
create index if not exists whatsmedi_provider_service_areas_category on public.whatsmedi_provider_service_areas(service_category, active);

create table if not exists public.whatsmedi_healthcare_intents (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  requester_id uuid not null references auth.users(id),
  care_recipient_id uuid not null,
  service_category text not null,
  service_code text,
  journey_status text not null check (journey_status in ('QUALIFIED','UNSERVED','MATCH_PENDING','MATCHED','PROVIDER_REQUESTED','ACCEPTED','BOOKED','IN_PROGRESS','COMPLETED','CANCELLED','EXPIRED','FAILED')),
  service_geography_ref text not null,
  consent_ref text not null,
  purpose text not null,
  source text not null,
  provenance_ref text not null,
  idempotency_key text not null,
  expires_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(account_id, idempotency_key)
);
create index if not exists whatsmedi_healthcare_intents_unserved on public.whatsmedi_healthcare_intents(journey_status, service_category, service_geography_ref);

create table if not exists public.whatsmedi_healthmap_events (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  event_type text not null,
  aggregate_id uuid not null,
  idempotency_key text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  unique(account_id, idempotency_key)
);

create table if not exists public.whatsmedi_healthmap_projection (
  projection_key text primary key,
  geography_bucket text not null,
  service_category text not null,
  qualified_count integer not null default 0 check (qualified_count >= 0),
  matched_count integer not null default 0 check (matched_count >= 0),
  unserved_count integer not null default 0 check (unserved_count >= 0),
  completed_count integer not null default 0 check (completed_count >= 0),
  projection_version integer not null default 1,
  source_event_cursor timestamptz,
  freshness_at timestamptz,
  suppressed boolean not null default true,
  suppression_reason text,
  updated_at timestamptz not null default now()
);

commit;
