-- Forward-only linkage metadata for handing a rematched intent to canonical Gate 5.
begin;
alter table public.whatsmedi_healthcare_intents add column if not exists matched_provider_id uuid;
alter table public.whatsmedi_healthcare_intents add column if not exists matched_service_id uuid;
alter table public.whatsmedi_healthcare_intents add column if not exists match_reason text;
alter table public.whatsmedi_healthcare_intents add column if not exists causation_event_id uuid;
commit;
