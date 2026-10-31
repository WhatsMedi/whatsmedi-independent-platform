-- Gate 5 additive appointment supply contracts. Hosted preflight: docs/gates/gate-5/preflight.
begin;
alter table public.whatsmedi_providers
 add column participation_status text not null default 'inactive' check(participation_status in ('inactive','active')),
 add column participation_reference text,
 add column verification_reference text,
 add column verification_actor uuid references auth.users(id),
 add column verification_expires_at timestamptz;
alter table public.whatsmedi_services
 add column capability_code text,
 add column delivery_mode text check(delivery_mode in ('clinic','remote')),
 add column location_code text,
 add column duration_minutes integer check(duration_minutes>0);

create table public.whatsmedi_supply_slots (
 id uuid primary key default gen_random_uuid(), service_id uuid not null references public.whatsmedi_services(id),
 starts_at timestamptz not null, ends_at timestamptz not null, timezone text not null,
 capacity integer not null check(capacity>0), state text not null default 'open' check(state in ('open','closed')),
 version integer not null default 1, created_by uuid not null references auth.users(id),
 check(ends_at>starts_at), unique(service_id,starts_at)
);
create table public.whatsmedi_marketplace_offerings (
 id uuid primary key default gen_random_uuid(), service_id uuid not null unique references public.whatsmedi_services(id),
 terms text not null check(length(trim(terms))>0), price_minor integer not null check(price_minor>=0),
 currency text not null check(currency ~ '^[A-Z]{3}$'), eligibility text not null default 'appointment_request_only'
 check(eligibility='appointment_request_only'), active boolean not null default true, version integer not null default 1
);
create table public.whatsmedi_marketplace_matches (
 id uuid primary key default gen_random_uuid(), account_id uuid not null references public.accounts(id),
 person_id uuid not null references public.whatsmedi_persons(id), offering_id uuid not null references public.whatsmedi_marketplace_offerings(id),
 slot_id uuid not null references public.whatsmedi_supply_slots(id), slot_version integer not null,
 offering_version integer not null, provenance jsonb not null, expires_at timestamptz not null,
 correlation_id text not null, created_at timestamptz not null default now()
);
create table public.whatsmedi_provider_requests (
 id uuid primary key references public.whatsmedi_action_executions(id),
 appointment_id uuid not null unique references public.whatsmedi_appointments(id),
 match_id uuid not null unique references public.whatsmedi_marketplace_matches(id),
 slot_id uuid not null references public.whatsmedi_supply_slots(id),
 provider_id uuid not null references public.whatsmedi_providers(id),
 account_id uuid not null references public.accounts(id), person_id uuid not null references public.whatsmedi_persons(id),
 state text not null check(state in ('reserved','accepted','rejected','cancelled','failed','completed')),
 version integer not null default 1, reservation_expires_at timestamptz not null,
 correlation_id text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index whatsmedi_provider_requests_slot on public.whatsmedi_provider_requests(slot_id,state);
create index whatsmedi_provider_requests_provider on public.whatsmedi_provider_requests(provider_id,created_at);

create function public.whatsmedi_supply_authority(p_service uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare result jsonb;
begin
 select jsonb_build_object('providerId',p.id,'serviceId',s.id,'clinicId',s.clinic_id,'providerAccountId',p.account_id,
 'capability',s.capability_code,'deliveryMode',s.delivery_mode,'location',s.location_code,'serviceName',s.name,
 'verificationReference',p.verification_reference,'verificationExpiresAt',p.verification_expires_at,
 'durationMinutes',s.duration_minutes) into result
 from public.whatsmedi_services s join public.whatsmedi_providers p on p.id=s.provider_id and p.account_id=s.account_id
 join public.whatsmedi_provider_clinics pc on pc.provider_id=p.id and pc.clinic_id=s.clinic_id and pc.account_id=p.account_id
 join public.whatsmedi_digital_clinics d on d.clinic_id=s.clinic_id and d.account_id=s.account_id
 join auth.users u on u.id=p.user_id join public.profiles member on member.user_id=u.id and member.account_id=p.account_id
 where s.id=p_service and s.active and p.active and p.mobile_verified_at is not null and u.phone_confirmed_at is not null
 and member.account_role::text in ('owner','admin','agent')
 and p.participation_status='active' and nullif(trim(p.participation_reference),'') is not null
 and p.professional_verification='verified' and p.verification_actor is not null and p.verification_actor<>p.user_id
 and nullif(trim(p.verification_reference),'') is not null and p.verification_expires_at>now()
 and d.crm_status='active' and d.caredesk_status='active'
 and s.capability_code is not null and s.delivery_mode is not null and s.location_code is not null and s.duration_minutes is not null
 for share of s,p,pc,d,u,member;
 if result is null then raise exception 'Verified active supply required' using errcode='42501'; end if;
 return result;
end $$;

create function public.whatsmedi_supply_owner(p_account uuid,p_actor uuid,p_provider uuid) returns void
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
 perform public.whatsmedi_require_operator(p_account,p_actor);
 perform 1 from public.whatsmedi_providers p join auth.users u on u.id=p.user_id
 where p.id=p_provider and p.account_id=p_account and p.user_id=p_actor and p.active
 and p.mobile_verified_at is not null and u.phone_confirmed_at is not null for share of p,u;
 if not found then raise exception 'Assigned provider ownership required' using errcode='42501'; end if;
end $$;

create function public.whatsmedi_supply_consent(p_account uuid,p_person uuid) returns void
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 perform 1 from public.whatsmedi_person_accounts where account_id=p_account and person_id=p_person and status='active' for share;
 if not found then raise exception 'Active subject required' using errcode='42501'; end if;
 perform 1 from public.whatsmedi_person_authorizations where account_id=p_account and person_id=p_person
 and actor_type='patient' and actor_id=p_person::text and relationship='self' and purpose='appointment_booking'
 and status='active' and granted_at<=now() and (expires_at is null or expires_at>now()) for share;
 if not found then raise exception 'Current booking authorization required' using errcode='42501'; end if;
end $$;

-- Single provider management command surface, authenticated at the application boundary.
create function public.whatsmedi_supply_manage(p_account uuid,p_actor uuid,p_key text,p_operation text,p_input jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare s public.whatsmedi_services; slot public.whatsmedi_supply_slots; prior public.whatsmedi_operational_commands;
 result jsonb; rid uuid; provider uuid; occupied integer;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
 perform public.whatsmedi_require_operator(p_account,p_actor);
 if nullif(trim(p_key),'') is null then raise exception 'Command key required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_account::text||p_key,0));
 select * into prior from public.whatsmedi_operational_commands where account_id=p_account and command_key=p_key;
 if prior.command_key is not null then
  if prior.actor_id<>p_actor or prior.operation<>('supply.'||p_operation) or prior.payload<>p_input then raise exception 'Command conflict' using errcode='23505'; end if;
  return prior.result;
 end if;
 provider:=(p_input->>'providerId')::uuid;
 if p_operation='verify' then
  if not exists(select 1 from public.profiles where account_id=p_account and user_id=p_actor and account_role::text in ('owner','admin'))
  or not exists(select 1 from public.whatsmedi_providers where id=provider and account_id=p_account and user_id<>p_actor)
  or nullif(trim(p_input->>'evidenceReference'),'') is null or (p_input->>'expiresAt')::timestamptz<=now() then
   raise exception 'Independent verification reviewer and evidence required' using errcode='42501'; end if;
  update public.whatsmedi_providers set professional_verification=case when (p_input->>'verified')::boolean then 'verified' else 'not_verified' end,
   verification_reference=p_input->>'evidenceReference',verification_actor=p_actor,verification_expires_at=(p_input->>'expiresAt')::timestamptz
   where id=provider and account_id=p_account;
  result:=jsonb_build_object('providerId',provider,'reviewed',true);
 else
  perform public.whatsmedi_supply_owner(p_account,p_actor,provider);
  if p_operation='participate' then
   if nullif(trim(p_input->>'evidenceReference'),'') is null then raise exception 'Participation evidence required'; end if;
   update public.whatsmedi_providers set participation_status=case when (p_input->>'active')::boolean then 'active' else 'inactive' end,
   participation_reference=p_input->>'evidenceReference' where id=provider;
   result:=jsonb_build_object('providerId',provider,'recorded',true);
  else
   select * into s from public.whatsmedi_services where id=(p_input->>'serviceId')::uuid and provider_id=provider and account_id=p_account for update;
   if s.id is null then raise exception 'Owned service required' using errcode='42501'; end if;
   if p_operation='capability' then
    if nullif(trim(p_input->>'capability'),'') is null or nullif(trim(p_input->>'location'),'') is null then raise exception 'Capability/location required'; end if;
    update public.whatsmedi_services set capability_code=p_input->>'capability',delivery_mode=p_input->>'deliveryMode',
    location_code=p_input->>'location',duration_minutes=(p_input->>'durationMinutes')::integer where id=s.id;
    result:=jsonb_build_object('serviceId',s.id);
   elsif p_operation='offering' then
    insert into public.whatsmedi_marketplace_offerings(service_id,terms,price_minor,currency,active)
    values(s.id,p_input->>'terms',(p_input->>'priceMinor')::integer,p_input->>'currency',coalesce((p_input->>'active')::boolean,true))
    on conflict(service_id) do update set terms=excluded.terms,price_minor=excluded.price_minor,currency=excluded.currency,active=excluded.active,version=whatsmedi_marketplace_offerings.version+1 returning id into rid;
    result:=jsonb_build_object('offeringId',rid);
   elsif p_operation='slot' then
    perform public.whatsmedi_supply_authority(s.id);
    if not exists(select 1 from pg_timezone_names where name=p_input->>'timezone') then raise exception 'IANA timezone required'; end if;
    if (p_input->>'startsAt')::timestamptz<=now() or (p_input->>'endsAt')::timestamptz-(p_input->>'startsAt')::timestamptz<>make_interval(mins=>s.duration_minutes) then raise exception 'Future service-duration slot required'; end if;
    if p_input->>'slotId' is null then
     insert into public.whatsmedi_supply_slots(service_id,starts_at,ends_at,timezone,capacity,created_by)
     values(s.id,(p_input->>'startsAt')::timestamptz,(p_input->>'endsAt')::timestamptz,p_input->>'timezone',(p_input->>'capacity')::integer,p_actor) returning id into rid;
    else
     select * into slot from public.whatsmedi_supply_slots where id=(p_input->>'slotId')::uuid and service_id=s.id for update;
     if slot.id is null or slot.version is distinct from (p_input->>'version')::integer then raise exception 'Stale slot' using errcode='23505'; end if;
     select count(*) into occupied from public.whatsmedi_provider_requests where slot_id=slot.id and (state in ('accepted','completed') or (state='reserved' and reservation_expires_at>now()));
     if occupied>0 then raise exception 'Cannot change allocated slot' using errcode='23505'; end if;
     update public.whatsmedi_supply_slots set starts_at=(p_input->>'startsAt')::timestamptz,ends_at=(p_input->>'endsAt')::timestamptz,
     timezone=p_input->>'timezone',capacity=(p_input->>'capacity')::integer,state=coalesce(p_input->>'state','open'),version=version+1 where id=slot.id;
     rid:=slot.id;
    end if;
    result:=jsonb_build_object('slotId',rid);
   else raise exception 'Unsupported supply command'; end if;
  end if;
 end if;
 insert into public.whatsmedi_operational_commands(account_id,command_key,actor_id,operation,payload,result) values(p_account,p_key,p_actor,'supply.'||p_operation,p_input,result);
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,p_key,'gate5.supply.'||p_operation,jsonb_build_object('actorId',p_actor,'input',p_input,'result',result));
 return result;
end $$;

create function public.whatsmedi_marketplace_match(p_account uuid,p_actor uuid,p_person uuid,p_input jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare row record; authority jsonb; mid uuid; results jsonb:='[]'; expires timestamptz;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
 perform public.whatsmedi_require_operator(p_account,p_actor);
 perform public.whatsmedi_require_consent(p_account,p_person,p_actor,'care_coordination');
 perform public.whatsmedi_supply_consent(p_account,p_person);
 for row in select a.*,o.id offering_id,o.version offering_version,o.terms,o.price_minor,o.currency from public.whatsmedi_supply_slots a
 join public.whatsmedi_services s on s.id=a.service_id join public.whatsmedi_marketplace_offerings o on o.service_id=s.id and o.active
 where s.capability_code=p_input->>'capability' and s.location_code=p_input->>'location' and s.delivery_mode=p_input->>'deliveryMode'
 and a.state='open' and a.starts_at>now() and a.starts_at>=(p_input->>'from')::timestamptz and a.ends_at<=(p_input->>'to')::timestamptz
 and (select count(*) from public.whatsmedi_provider_requests r where r.slot_id=a.id and (r.state in ('accepted','completed') or (r.state='reserved' and r.reservation_expires_at>now())))<a.capacity
 order by a.starts_at,a.id limit 20 loop
  begin authority:=public.whatsmedi_supply_authority(row.service_id); exception when insufficient_privilege then continue; end;
  expires:=least(now()+interval '5 minutes',row.starts_at,(authority->>'verificationExpiresAt')::timestamptz);
  authority:=authority||jsonb_build_object('slotId',row.id,'slotVersion',row.version,'startsAt',row.starts_at,'endsAt',row.ends_at,'timezone',row.timezone,
  'offeringId',row.offering_id,'offeringVersion',row.offering_version,'terms',row.terms,'priceMinor',row.price_minor,'currency',row.currency,
  'eligibility','appointment_request_only','clinicalEligibilityEstablished',false);
  insert into public.whatsmedi_marketplace_matches(account_id,person_id,offering_id,slot_id,slot_version,offering_version,provenance,expires_at,correlation_id)
  values(p_account,p_person,row.offering_id,row.id,row.version,row.offering_version,authority,expires,coalesce(p_input->>'correlationId',gen_random_uuid()::text)) returning id into mid;
  results:=results||jsonb_build_array(authority||jsonb_build_object('matchId',mid,'expiresAt',expires));
 end loop;
 return results;
end $$;

create function public.whatsmedi_gate5_context(p_account uuid,p_person uuid,p_match uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare m public.whatsmedi_marketplace_matches; a public.whatsmedi_supply_slots; o public.whatsmedi_marketplace_offerings; supply jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
 perform public.whatsmedi_supply_consent(p_account,p_person);
 select * into m from public.whatsmedi_marketplace_matches where id=p_match and account_id=p_account and person_id=p_person;
 if m.id is null or m.expires_at<=now() then raise exception 'Current scoped match required' using errcode='42501'; end if;
 select * into a from public.whatsmedi_supply_slots where id=m.slot_id;
 select * into o from public.whatsmedi_marketplace_offerings where id=m.offering_id;
 supply:=public.whatsmedi_supply_authority(a.service_id);
 if a.state<>'open' or a.starts_at<=now() or a.version<>m.slot_version or o.version<>m.offering_version or not o.active
 or supply is distinct from (m.provenance - array['slotId','slotVersion','startsAt','endsAt','timezone','offeringId','offeringVersion','terms','priceMinor','currency','eligibility','clinicalEligibilityEstablished']) then
 raise exception 'Stale supply or offering' using errcode='23505'; end if;
 return m.provenance||jsonb_build_object('matchId',m.id,'correlationId',m.correlation_id,'expiresAt',m.expires_at);
end $$;

create function public.create_whatsmedi_gate5_appointment(p_execution_id uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare e public.whatsmedi_action_executions; ctx jsonb; a public.whatsmedi_supply_slots; answer jsonb; mid uuid;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
 select * into strict e from public.whatsmedi_action_executions where id=p_execution_id for update;
 if e.status<>'executing' or e.request->'input'->>'workflow' is distinct from 'gate5' then raise exception 'Governed Gate 5 claim required' using errcode='42501'; end if;
 mid:=(e.request->'input'->>'matchId')::uuid;
 -- Supply locks precede slot lock consistently with management.
 ctx:=public.whatsmedi_gate5_context(e.account_id,e.person_id,mid);
 select * into strict a from public.whatsmedi_supply_slots where id=(ctx->>'slotId')::uuid for update;
 ctx:=public.whatsmedi_gate5_context(e.account_id,e.person_id,mid);
 if ctx->>'providerId' is distinct from e.request->'input'->>'providerId' or ctx->>'serviceId' is distinct from e.request->'input'->>'serviceId'
 or (ctx->>'startsAt')::timestamptz is distinct from (e.request->'input'->>'scheduledAt')::timestamptz then raise exception 'Match substitution denied' using errcode='42501'; end if;
 if exists(select 1 from public.whatsmedi_provider_requests where id=e.id) then return jsonb_build_object('appointmentId',e.id,'providerId',ctx->>'providerId','personId',e.person_id,'status','pending'); end if;
 if (select count(*) from public.whatsmedi_provider_requests where slot_id=a.id and (state in ('accepted','completed') or (state='reserved' and reservation_expires_at>now())))>=a.capacity then raise exception 'Capacity unavailable' using errcode='23505'; end if;
 answer:=public.create_whatsmedi_action_appointment(e.id);
 insert into public.whatsmedi_health_events(account_id,person_id,event_type,title,metadata,source,source_reference,verification_status,occurred_at,recorded_by)
 values(e.account_id,e.person_id,'provider_request_submitted','Governed provider request submitted',jsonb_build_object('gate','5','executionId',e.id,'providerState','requested','correlationId',e.correlation_id),'system_recorded',e.id::text,'verified',now(),e.actor_id);
 insert into public.whatsmedi_provider_requests(id,appointment_id,match_id,slot_id,provider_id,account_id,person_id,state,reservation_expires_at,correlation_id)
 values(e.id,e.id,mid,a.id,(ctx->>'providerId')::uuid,e.account_id,e.person_id,'reserved',least(now()+interval '15 minutes',a.starts_at),e.correlation_id);
 update public.whatsmedi_appointments set metadata=metadata||jsonb_build_object('gate','5','bookingState','reserved','matchId',mid,'serviceId',ctx->>'serviceId') where id=e.id;
 return answer;
end $$;

create function public.finish_whatsmedi_gate5_action(p_execution_id uuid,p_result jsonb,p_trace jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare e public.whatsmedi_action_executions; result jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
 select * into strict e from public.whatsmedi_action_executions where id=p_execution_id for update;
 if e.request->'input'->>'workflow' is distinct from 'gate5' then raise exception 'Gate 5 claim required'; end if;
 if e.status='completed' then return e.result; end if;
 if p_result->>'correlationId' is distinct from e.correlation_id or p_result->>'idempotencyKey' is distinct from e.idempotency_key then raise exception 'Attribution mismatch'; end if;
 if p_result->>'status'='completed' then
  if not exists(select 1 from public.whatsmedi_provider_requests where id=e.id and state='reserved') or p_result->'data'->>'appointmentId' is distinct from e.id::text or p_result->'data'->>'status' is distinct from 'pending' then raise exception 'Authoritative pending request required'; end if;
 elsif exists(select 1 from public.whatsmedi_provider_requests where id=e.id) then raise exception 'Ambiguous request requires reconciliation'; end if;
 result:=public.finish_whatsmedi_action(e.id,p_result,p_trace);
 insert into public.whatsmedi_health_events(account_id,person_id,event_type,title,metadata,source,source_reference,verification_status,occurred_at,recorded_by)
 values(e.account_id,e.person_id,'provider_request_created','Provider request result',jsonb_build_object('gate','5','executionId',e.id,'status',p_result->>'status','providerState',case when p_result->>'status'='completed' then 'reserved' else 'failed' end,'correlationId',e.correlation_id),'system_recorded',e.id::text,'verified',now(),e.actor_id);
 return result;
end $$;

create function public.whatsmedi_provider_decide(p_account uuid,p_actor uuid,p_request uuid,p_key text,p_version integer,p_state text,p_evidence text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare r public.whatsmedi_provider_requests; prior public.whatsmedi_operational_commands; payload jsonb; result jsonb; event_id uuid;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
 select * into strict r from public.whatsmedi_provider_requests where id=p_request;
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
 perform 1 from public.whatsmedi_supply_slots where id=r.slot_id for update;
 select * into strict r from public.whatsmedi_provider_requests where id=p_request for update;
 if r.version is distinct from p_version then raise exception 'Stale request' using errcode='23505'; end if;
 if not ((r.state='reserved' and p_state in ('accepted','rejected','cancelled','failed')) or (r.state='accepted' and p_state in ('completed','cancelled','failed'))) then raise exception 'Invalid provider transition' using errcode='22023'; end if;
 if not exists(select 1 from public.whatsmedi_action_executions execution where execution.id=r.id and execution.status='completed' and execution.result->>'status'='completed') then raise exception 'Finalized governed request required' using errcode='42501'; end if;
 if p_state='accepted' then
  perform public.whatsmedi_supply_authority((select service_id from public.whatsmedi_supply_slots where id=r.slot_id));
  if r.reservation_expires_at<=now() then raise exception 'Reservation expired' using errcode='23505'; end if;
 end if;
 if nullif(trim(p_evidence),'') is null then raise exception 'Attributable provider evidence required' using errcode='22023'; end if;
 update public.whatsmedi_provider_requests set state=p_state,version=version+1,updated_at=now() where id=r.id;
 update public.whatsmedi_appointments set status=case p_state when 'accepted' then 'confirmed' when 'completed' then 'completed' else 'cancelled' end,
 metadata=metadata||jsonb_build_object('bookingState',p_state,'providerStatus',p_state,'providerActor',p_actor,'providerEvidence',p_evidence),updated_at=now() where id=r.appointment_id and account_id=r.account_id;
 insert into public.whatsmedi_health_events(account_id,person_id,event_type,title,metadata,source,source_reference,verification_status,occurred_at,recorded_by)
 values(r.account_id,r.person_id,'provider_operational_state','Provider request '||p_state,
 jsonb_build_object('gate','5','requestId',r.id,'executionId',r.id,'providerId',r.provider_id,'providerActor',p_actor,'providerState',p_state,'version',r.version+1,'correlationId',r.correlation_id,'evidenceReference',p_evidence,'fulfilmentIndependentlyVerified',false),
 'provider_entered',r.id::text,'verified',now(),p_actor) returning id into event_id;
 result:=jsonb_build_object('requestId',r.id,'state',p_state,'version',r.version+1,'eventId',event_id,'actorId',p_actor,'correlationId',r.correlation_id);
 insert into public.whatsmedi_operational_commands(account_id,command_key,actor_id,operation,payload,result) values(p_account,p_key,p_actor,'provider.decide',payload,result);
 return result;
end $$;

create function public.whatsmedi_provider_inbox(p_account uuid,p_actor uuid,p_provider uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare result jsonb;
begin
 perform public.whatsmedi_supply_owner(p_account,p_actor,p_provider);
 select coalesce(jsonb_agg(jsonb_build_object('requestId',r.id,'state',r.state,'version',r.version,'reservationExpiresAt',r.reservation_expires_at,
 'reservationExpired',r.state='reserved' and r.reservation_expires_at<=now(),'correlationId',r.correlation_id,'serviceId',a.service_id,'startsAt',a.starts_at,'endsAt',a.ends_at,'timezone',a.timezone) order by r.created_at),'[]') into result
 from public.whatsmedi_provider_requests r join public.whatsmedi_supply_slots a on a.id=r.slot_id
 where r.provider_id=p_provider
 and exists(select 1 from public.whatsmedi_action_executions e where e.id=r.id and e.status='completed' and e.result->>'status'='completed')
 and exists(select 1 from public.whatsmedi_person_accounts pa where pa.account_id=r.account_id and pa.person_id=r.person_id and pa.status='active')
 and exists(select 1 from public.whatsmedi_person_authorizations c where c.account_id=r.account_id and c.person_id=r.person_id and c.actor_type='patient' and c.actor_id=r.person_id::text and c.relationship='self' and c.purpose='appointment_booking' and c.status='active' and c.granted_at<=now() and (c.expires_at is null or c.expires_at>now()));
 return result;
end $$;

-- Gate 5 event writes are confined to owner-executed commands; direct client forgery denied.
create function public.whatsmedi_gate5_event_guard() returns trigger language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
 if tg_op='INSERT' then
  if new.metadata->>'gate'='5' and current_user not in ('postgres','supabase_admin') then raise exception 'Provider event command required' using errcode='42501'; end if;
  return new;
 end if;
 if old.metadata->>'gate'='5' or (tg_op='UPDATE' and new.metadata->>'gate'='5') then raise exception 'Provider event history immutable'; end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
create trigger whatsmedi_gate5_events before insert or update or delete on public.whatsmedi_health_events for each row execute function public.whatsmedi_gate5_event_guard();

do $$ declare t text; f record; begin
 foreach t in array array['whatsmedi_supply_slots','whatsmedi_marketplace_offerings','whatsmedi_marketplace_matches','whatsmedi_provider_requests'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
 execute format('grant select on public.%I to service_role',t);
 end loop;
 for f in select p.oid::regprocedure sig,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in
 ('whatsmedi_supply_authority','whatsmedi_supply_owner','whatsmedi_supply_consent','whatsmedi_supply_manage','whatsmedi_marketplace_match','whatsmedi_gate5_context','create_whatsmedi_gate5_appointment','finish_whatsmedi_gate5_action','whatsmedi_provider_decide','whatsmedi_provider_inbox','whatsmedi_gate5_event_guard') loop
 execute format('revoke all on function %s from public,anon,authenticated,service_role',f.sig);
 if f.proname not in ('whatsmedi_supply_authority','whatsmedi_supply_owner','whatsmedi_supply_consent','whatsmedi_gate5_event_guard') then execute format('grant execute on function %s to service_role',f.sig); end if;
 end loop;
end $$;
notify pgrst,'reload schema';
commit;
