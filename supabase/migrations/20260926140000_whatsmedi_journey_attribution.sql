-- Gate 2 Batch 2A. Additive columns and insert triggers only.
-- No backfill. No NOT NULL change. Existing journey rows are not updated.
-- Safe to execute again: column, function, trigger, and index creation are idempotent.
-- Not applied to live Supabase by this batch.
begin;

alter table public.whatsmedi_journeys
  add column if not exists created_by uuid references auth.users(id);

create or replace function public.whatsmedi_journey_attribution()
returns trigger language plpgsql as $$
begin
  if new.created_by is null then
    new.created_by := new.owner_user_id;
  end if;
  return new;
end $$;

drop trigger if exists whatsmedi_journeys_attribution on public.whatsmedi_journeys;
create trigger whatsmedi_journeys_attribution
before insert on public.whatsmedi_journeys
for each row execute function public.whatsmedi_journey_attribution();

alter table public.whatsmedi_journey_steps
  add column if not exists step_type text,
  add column if not exists status text,
  add column if not exists sequence integer,
  add column if not exists assigned_user_id uuid references auth.users(id);

create or replace function public.whatsmedi_journey_step_shape()
returns trigger language plpgsql as $$
begin
  if new.step_type is null then new.step_type := new.state; end if;
  if new.assigned_user_id is null then new.assigned_user_id := new.owner_user_id; end if;
  if new.status is null then
    new.status := case when new.state = 'ACTION_FAILED' then 'failed' else 'completed' end;
  end if;
  if new.sequence is null then
    select coalesce(max(sequence), 0) + 1 into new.sequence
    from public.whatsmedi_journey_steps where journey_id = new.journey_id;
  end if;
  return new;
end $$;

drop trigger if exists whatsmedi_journey_steps_shape on public.whatsmedi_journey_steps;
create trigger whatsmedi_journey_steps_shape
before insert on public.whatsmedi_journey_steps
for each row execute function public.whatsmedi_journey_step_shape();

create unique index if not exists whatsmedi_journey_steps_sequence
  on public.whatsmedi_journey_steps(journey_id, sequence);

commit;
