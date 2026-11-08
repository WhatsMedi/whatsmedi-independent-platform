-- Durable, nullable provenance for provider assignment and recovery history.
-- Historical rows remain explicitly unknown; this migration does not infer evidence.
alter table public.whatsmedi_provider_requests
  add column if not exists eligibility_provenance jsonb,
  add column if not exists recovery_provenance jsonb;

comment on column public.whatsmedi_provider_requests.eligibility_provenance is
  'Nullable canonical eligibility evidence captured at assignment time; null means UNKNOWN_HISTORICAL.';
comment on column public.whatsmedi_provider_requests.recovery_provenance is
  'Nullable explicit recovery/rematch provenance; never overwrites original assignment evidence.';

create index if not exists whatsmedi_provider_requests_eligibility_decision
  on public.whatsmedi_provider_requests ((eligibility_provenance->>'decision'));

