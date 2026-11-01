-- Gate 5 account-safe correction (approval-ready; not applied to any hosted project).
-- Requires 20261003120000_whatsmedi_gate5_supply.sql and the WhatsMedi identity
--/operational-spine migrations. This migration is additive and aborts rather than
-- guessing when existing rows cannot be backfilled safely.
begin;

alter table public.whatsmedi_supply_slots add column if not exists account_id uuid;
alter table public.whatsmedi_marketplace_offerings add column if not exists account_id uuid;
alter table public.whatsmedi_marketplace_matches add column if not exists provider_account_id uuid;
alter table public.whatsmedi_provider_requests add column if not exists provider_account_id uuid;

update public.whatsmedi_supply_slots slots
set account_id = services.account_id
from public.whatsmedi_services services
where services.id = slots.service_id and slots.account_id is null;
update public.whatsmedi_marketplace_offerings offerings
set account_id = services.account_id
from public.whatsmedi_services services
where services.id = offerings.service_id and offerings.account_id is null;
update public.whatsmedi_marketplace_matches matches
set provider_account_id = offerings.account_id
from public.whatsmedi_marketplace_offerings offerings
where offerings.id = matches.offering_id and matches.provider_account_id is null;
update public.whatsmedi_provider_requests requests
set provider_account_id = providers.account_id
from public.whatsmedi_providers providers
where providers.id = requests.provider_id and requests.provider_account_id is null;

do $$
begin
  if exists (select 1 from public.whatsmedi_supply_slots where account_id is null)
     or exists (select 1 from public.whatsmedi_marketplace_offerings where account_id is null)
     or exists (select 1 from public.whatsmedi_marketplace_matches where provider_account_id is null)
     or exists (select 1 from public.whatsmedi_provider_requests where provider_account_id is null) then
    raise exception 'Gate 5 account backfill incomplete; no constraints were applied';
  end if;
end $$;

alter table public.whatsmedi_supply_slots alter column account_id set not null;
alter table public.whatsmedi_marketplace_offerings alter column account_id set not null;
alter table public.whatsmedi_marketplace_matches alter column provider_account_id set not null;
alter table public.whatsmedi_provider_requests alter column provider_account_id set not null;

-- The original Gate 5 management RPC predates the account columns and does
-- not include them in slot/offering INSERTs. Derive the tenant from the
-- referenced service at the database boundary instead of trusting callers.
create or replace function public.whatsmedi_gate5_fill_service_account()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare service_account uuid;
begin
  select account_id into service_account
    from public.whatsmedi_services
   where id = new.service_id;
  if service_account is null then
    raise exception 'Service account required' using errcode='23503';
  end if;
  if new.account_id is not null and new.account_id is distinct from service_account then
    raise exception 'Service account mismatch' using errcode='42501';
  end if;
  new.account_id := service_account;
  return new;
end $$;
revoke all on function public.whatsmedi_gate5_fill_service_account() from public, anon, authenticated, service_role;
grant execute on function public.whatsmedi_gate5_fill_service_account() to service_role;

drop trigger if exists whatsmedi_gate5_slot_account on public.whatsmedi_supply_slots;
create trigger whatsmedi_gate5_slot_account
before insert or update of service_id, account_id on public.whatsmedi_supply_slots
for each row execute function public.whatsmedi_gate5_fill_service_account();

drop trigger if exists whatsmedi_gate5_offering_account on public.whatsmedi_marketplace_offerings;
create trigger whatsmedi_gate5_offering_account
before insert or update of service_id, account_id on public.whatsmedi_marketplace_offerings
for each row execute function public.whatsmedi_gate5_fill_service_account();

create or replace function public.whatsmedi_gate5_fill_provider_account()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare provider_account uuid;
begin
  select account_id into provider_account from public.whatsmedi_providers where id = new.provider_id;
  if provider_account is null then raise exception 'Provider account required' using errcode='23503'; end if;
  if new.provider_account_id is not null and new.provider_account_id is distinct from provider_account then
    raise exception 'Provider account mismatch' using errcode='42501';
  end if;
  new.provider_account_id := provider_account;
  return new;
end $$;
revoke all on function public.whatsmedi_gate5_fill_provider_account() from public, anon, authenticated, service_role;
grant execute on function public.whatsmedi_gate5_fill_provider_account() to service_role;
drop trigger if exists whatsmedi_gate5_provider_account on public.whatsmedi_provider_requests;
create trigger whatsmedi_gate5_provider_account
before insert or update of provider_id, provider_account_id on public.whatsmedi_provider_requests
for each row execute function public.whatsmedi_gate5_fill_provider_account();

create or replace function public.whatsmedi_gate5_fill_match_provider_account()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare offering_account uuid;
begin
  select account_id into offering_account from public.whatsmedi_marketplace_offerings where id = new.offering_id;
  if offering_account is null then raise exception 'Offering account required' using errcode='23503'; end if;
  if new.provider_account_id is not null and new.provider_account_id is distinct from offering_account then
    raise exception 'Provider account mismatch' using errcode='42501';
  end if;
  new.provider_account_id := offering_account;
  return new;
end $$;
revoke all on function public.whatsmedi_gate5_fill_match_provider_account() from public, anon, authenticated, service_role;
grant execute on function public.whatsmedi_gate5_fill_match_provider_account() to service_role;
drop trigger if exists whatsmedi_gate5_match_provider_account on public.whatsmedi_marketplace_matches;
create trigger whatsmedi_gate5_match_provider_account
before insert or update of offering_id, provider_account_id on public.whatsmedi_marketplace_matches
for each row execute function public.whatsmedi_gate5_fill_match_provider_account();

create unique index if not exists whatsmedi_supply_slots_account_id
  on public.whatsmedi_supply_slots(account_id, id);
create unique index if not exists whatsmedi_offerings_account_id
  on public.whatsmedi_marketplace_offerings(account_id, id);
create unique index if not exists whatsmedi_matches_account_id
  on public.whatsmedi_marketplace_matches(account_id, id);
create unique index if not exists whatsmedi_matches_provider_account_id
  on public.whatsmedi_marketplace_matches(provider_account_id, id);
create unique index if not exists whatsmedi_appointments_account_id
  on public.whatsmedi_appointments(account_id, id);

-- A match belongs to two accounts by design: account_id is the seeker
-- account, while provider_account_id owns the offering and slot. The
-- provider-side account is derived from the verified service, never accepted
-- from client input.
create or replace function public.whatsmedi_marketplace_match(
  p_account uuid, p_actor uuid, p_person uuid, p_input jsonb
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare row record; authority jsonb; mid uuid; results jsonb := '[]'; expires timestamptz;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
  perform public.whatsmedi_require_operator(p_account,p_actor);
  perform public.whatsmedi_require_consent(p_account,p_person,p_actor,'care_coordination');
  perform public.whatsmedi_supply_consent(p_account,p_person);
  for row in
    select a.*, s.account_id provider_account_id, o.id offering_id, o.version offering_version,
      o.terms, o.price_minor, o.currency
    from public.whatsmedi_supply_slots a
    join public.whatsmedi_services s on s.id=a.service_id and s.account_id=a.account_id
    join public.whatsmedi_marketplace_offerings o on o.service_id=s.id and o.account_id=s.account_id and o.active
    where s.capability_code=p_input->>'capability'
      and s.location_code=p_input->>'location'
      and s.delivery_mode=p_input->>'deliveryMode'
      and a.state='open' and a.starts_at>now()
      and a.starts_at>=(p_input->>'from')::timestamptz
      and a.ends_at<=(p_input->>'to')::timestamptz
      and (select count(*) from public.whatsmedi_provider_requests r
           where r.provider_account_id=a.account_id and r.slot_id=a.id
             and (r.state in ('accepted','completed') or (r.state='reserved' and r.reservation_expires_at>now())))<a.capacity
    order by a.starts_at,a.id limit 20
  loop
    begin authority:=public.whatsmedi_supply_authority(row.service_id); exception when insufficient_privilege then continue; end;
    expires:=least(now()+interval '5 minutes',row.starts_at,(authority->>'verificationExpiresAt')::timestamptz);
    authority:=authority||jsonb_build_object('slotId',row.id,'slotVersion',row.version,'startsAt',row.starts_at,'endsAt',row.ends_at,'timezone',row.timezone,
      'offeringId',row.offering_id,'offeringVersion',row.offering_version,'terms',row.terms,'priceMinor',row.price_minor,'currency',row.currency,
      'eligibility','appointment_request_only','clinicalEligibilityEstablished',false);
    insert into public.whatsmedi_marketplace_matches(account_id,provider_account_id,person_id,offering_id,slot_id,slot_version,offering_version,provenance,expires_at,correlation_id)
      values(p_account,row.provider_account_id,p_person,row.offering_id,row.id,row.version,row.offering_version,authority,expires,coalesce(p_input->>'correlationId',gen_random_uuid()::text)) returning id into mid;
    results:=results||jsonb_build_array(authority||jsonb_build_object('matchId',mid,'expiresAt',expires));
  end loop;
  return results;
end $$;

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
  references public.whatsmedi_person_accounts(account_id, person_id),
  add constraint match_provider_offering_fk
  foreign key (provider_account_id, offering_id)
  references public.whatsmedi_marketplace_offerings(account_id, id),
  add constraint match_provider_slot_fk
  foreign key (provider_account_id, slot_id)
  references public.whatsmedi_supply_slots(account_id, id);
alter table public.whatsmedi_provider_requests
  add constraint request_account_person_fk
  foreign key (account_id, person_id)
  references public.whatsmedi_person_accounts(account_id, person_id),
  add constraint request_provider_account_fk
  foreign key (provider_account_id, provider_id)
  references public.whatsmedi_providers(account_id, id),
  add constraint request_account_match_fk
  foreign key (account_id, match_id)
  references public.whatsmedi_marketplace_matches(account_id, id),
  add constraint request_provider_slot_fk
  foreign key (provider_account_id, slot_id)
  references public.whatsmedi_supply_slots(account_id, id),
  add constraint request_account_appointment_fk
  foreign key (account_id, appointment_id)
  references public.whatsmedi_appointments(account_id, id);

create index if not exists whatsmedi_provider_requests_account_state
  on public.whatsmedi_provider_requests(account_id, state, created_at);
create index if not exists whatsmedi_provider_requests_account_provider
  on public.whatsmedi_provider_requests(account_id, provider_id, created_at);

-- The account check is intentionally before provider ownership lookup. This
-- prevents a valid provider from probing another tenant's request UUID.
create or replace function public.whatsmedi_provider_decide(
  p_account uuid, p_actor uuid, p_request uuid, p_key text, p_version integer,
  p_state text, p_evidence text
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r public.whatsmedi_provider_requests; prior public.whatsmedi_operational_commands;
  payload jsonb; result jsonb; event_id uuid;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
  select * into strict r from public.whatsmedi_provider_requests where id=p_request;
  if r.provider_account_id is distinct from p_account then raise exception 'Request outside account' using errcode='42501'; end if;
  perform public.whatsmedi_supply_owner(p_account,p_actor,r.provider_id);
  perform public.whatsmedi_supply_consent(r.account_id,r.person_id);
  if nullif(trim(p_key),'') is null then raise exception 'Command key required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_account::text||p_key,0));
  payload:=jsonb_build_object('requestId',p_request,'version',p_version,'state',p_state,'evidence',p_evidence);
  select * into prior from public.whatsmedi_operational_commands where account_id=p_account and command_key=p_key;
  if prior.command_key is not null then
    if prior.actor_id<>p_actor or prior.operation<>'provider.decide' or prior.payload<>payload then raise exception 'Command conflict' using errcode='23505'; end if;
    return prior.result;
  end if;
  perform 1 from public.whatsmedi_supply_slots where id=r.slot_id and account_id=p_account for update;
  select * into strict r from public.whatsmedi_provider_requests where id=p_request and provider_account_id=p_account for update;
  if r.version is distinct from p_version then raise exception 'Stale request' using errcode='23505'; end if;
  if not ((r.state='reserved' and p_state in ('accepted','rejected','cancelled','failed')) or (r.state='accepted' and p_state in ('completed','cancelled','failed'))) then raise exception 'Invalid provider transition' using errcode='22023'; end if;
  if not exists(select 1 from public.whatsmedi_action_executions execution where execution.id=r.id and execution.status='completed' and execution.result->>'status'='completed') then raise exception 'Finalized governed request required' using errcode='42501'; end if;
  if p_state='accepted' then
    perform public.whatsmedi_supply_authority((select service_id from public.whatsmedi_supply_slots where id=r.slot_id and account_id=p_account));
    if r.reservation_expires_at<=now() then raise exception 'Reservation expired' using errcode='23505'; end if;
  end if;
  if nullif(trim(p_evidence),'') is null then raise exception 'Attributable provider evidence required' using errcode='22023'; end if;
  update public.whatsmedi_provider_requests set state=p_state,version=version+1,updated_at=now() where id=r.id and provider_account_id=p_account;
  update public.whatsmedi_appointments set status=case p_state when 'accepted' then 'confirmed' when 'completed' then 'completed' else 'cancelled' end,
    metadata=metadata||jsonb_build_object('bookingState',p_state,'providerStatus',p_state,'providerActor',p_actor,'providerEvidence',p_evidence),updated_at=now()
    where id=r.appointment_id and account_id=r.account_id;
  insert into public.whatsmedi_health_events(account_id,person_id,event_type,title,metadata,source,source_reference,verification_status,occurred_at,recorded_by)
  values(r.account_id,r.person_id,'provider_operational_state','Provider request '||p_state,
    jsonb_build_object('gate','5','requestId',r.id,'executionId',r.id,'providerId',r.provider_id,'providerActor',p_actor,'providerState',p_state,'version',r.version+1,'correlationId',r.correlation_id,'evidenceReference',p_evidence,'fulfilmentIndependentlyVerified',false),
    'provider_entered',r.id::text,'verified',now(),p_actor) returning id into event_id;
  result:=jsonb_build_object('requestId',r.id,'state',p_state,'version',r.version+1,'eventId',event_id,'actorId',p_actor,'correlationId',r.correlation_id);
  insert into public.whatsmedi_operational_commands(account_id,command_key,actor_id,operation,payload,result) values(p_account,p_key,p_actor,'provider.decide',payload,result);
  return result;
end $$;

create or replace function public.whatsmedi_provider_inbox(
  p_account uuid, p_actor uuid, p_provider uuid
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare result jsonb;
begin
  perform public.whatsmedi_supply_owner(p_account,p_actor,p_provider);
  select coalesce(jsonb_agg(jsonb_build_object('requestId',r.id,'state',r.state,'version',r.version,'reservationExpiresAt',r.reservation_expires_at,
    'reservationExpired',r.state='reserved' and r.reservation_expires_at<=now(),'correlationId',r.correlation_id,'serviceId',a.service_id,'startsAt',a.starts_at,'endsAt',a.ends_at,'timezone',a.timezone) order by r.created_at),'[]') into result
  from public.whatsmedi_provider_requests r join public.whatsmedi_supply_slots a on a.id=r.slot_id and a.account_id=r.provider_account_id
  where r.provider_account_id=p_account and r.provider_id=p_provider
    and exists(select 1 from public.whatsmedi_action_executions e where e.id=r.id and e.status='completed' and e.result->>'status'='completed')
    and exists(select 1 from public.whatsmedi_person_accounts pa where pa.account_id=r.account_id and pa.person_id=r.person_id and pa.status='active')
    and exists(select 1 from public.whatsmedi_person_authorizations c where c.account_id=r.account_id and c.person_id=r.person_id and c.actor_type='patient' and c.actor_id=r.person_id::text and c.relationship='self' and c.purpose='appointment_booking' and c.status='active' and c.granted_at<=now() and (c.expires_at is null or c.expires_at>now()));
  return result;
end $$;

-- No browser role may call Gate 5 functions. The server-side governed adapter
-- is the only caller and must satisfy the checks above.
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('whatsmedi_supply_authority','whatsmedi_supply_owner','whatsmedi_supply_consent','whatsmedi_supply_manage','whatsmedi_marketplace_match','whatsmedi_gate5_context','create_whatsmedi_gate5_appointment','finish_whatsmedi_gate5_action','whatsmedi_provider_decide','whatsmedi_provider_inbox') loop
    execute format('revoke all on function %s from public, anon, authenticated',f.sig);
    execute format('grant execute on function %s to service_role',f.sig);
  end loop;
end $$;

commit;
