-- Local forward-only support for durable same-intent rematch processing.
begin;
alter table public.whatsmedi_healthcare_intents add column if not exists rematch_reason text;
alter table public.whatsmedi_healthcare_intents add column if not exists rematch_event_id uuid;
alter table public.whatsmedi_healthcare_intents add column if not exists consent_status text not null default 'ACTIVE';
alter table public.whatsmedi_healthcare_intents add column if not exists distance_km numeric(6,2);
create index if not exists whatsmedi_healthcare_intents_rematch_event on public.whatsmedi_healthcare_intents(rematch_event_id);
commit;
