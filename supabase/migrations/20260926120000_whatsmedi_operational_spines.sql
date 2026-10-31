-- Gate 2 only. Canonical identity, consent, CRM transactions and audit are reused.
begin;

create table public.whatsmedi_organisations (
 id uuid primary key default gen_random_uuid(), account_id uuid not null references public.accounts(id),
 name text not null check(length(trim(name))>0), unique(account_id), unique(account_id,id)
);
create table public.whatsmedi_clinics (
 id uuid primary key default gen_random_uuid(), account_id uuid not null, organisation_id uuid not null,
 name text not null check(length(trim(name))>0), created_at timestamptz not null default now(),
 foreign key(account_id,organisation_id) references public.whatsmedi_organisations(account_id,id), unique(account_id,id)
);
create table public.whatsmedi_providers (
 id uuid primary key default gen_random_uuid(), account_id uuid not null, person_id uuid not null,
 user_id uuid not null references auth.users(id), verified_phone text not null, mobile_verified_at timestamptz not null,
 professional_verification text not null default 'not_verified' check(professional_verification in ('not_verified','verified')),
 active boolean not null default true, unique(account_id,user_id), unique(account_id,id),
 foreign key(account_id,person_id) references public.whatsmedi_person_accounts(account_id,person_id)
);
create table public.whatsmedi_provider_clinics (
 account_id uuid not null, provider_id uuid not null, clinic_id uuid not null,
 role text not null check(role in ('owner','clinician')), primary key(provider_id,clinic_id),
 foreign key(account_id,provider_id) references public.whatsmedi_providers(account_id,id),
 foreign key(account_id,clinic_id) references public.whatsmedi_clinics(account_id,id)
);
create table public.whatsmedi_digital_clinics (
 id uuid primary key default gen_random_uuid(), account_id uuid not null, clinic_id uuid not null unique,
 crm_status text not null check(crm_status in ('active','suspended')),
 caredesk_status text not null check(caredesk_status in ('active','suspended')),
 activated_at timestamptz not null default now(),
 foreign key(account_id,clinic_id) references public.whatsmedi_clinics(account_id,id), unique(account_id,id)
);
create table public.whatsmedi_trial_entitlements (
 id uuid primary key default gen_random_uuid(), account_id uuid not null references public.accounts(id),
 product text not null, starts_at timestamptz not null default now(), ends_at timestamptz not null,
 status text not null default 'active' check(status in ('active','revoked')), unique(account_id,product), check(ends_at>starts_at)
);
create table public.whatsmedi_services (
 id uuid primary key default gen_random_uuid(), account_id uuid not null, provider_id uuid not null, clinic_id uuid not null,
 name text not null check(length(trim(name))>0), active boolean not null default true,
 foreign key(account_id,provider_id) references public.whatsmedi_providers(account_id,id),
 foreign key(account_id,clinic_id) references public.whatsmedi_clinics(account_id,id),
 foreign key(provider_id,clinic_id) references public.whatsmedi_provider_clinics(provider_id,clinic_id),
 unique(account_id,id), unique(clinic_id,provider_id,name)
);
create table public.whatsmedi_journey_definitions (
 code text primary key, version integer not null, name text not null
);
insert into public.whatsmedi_journey_definitions values('care_request',1,'Care request and follow-up');
create table public.whatsmedi_needs (
 id uuid primary key default gen_random_uuid(), account_id uuid not null, person_id uuid not null,
 description text not null check(length(trim(description))>0), source text not null,
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
 foreign key(account_id,person_id) references public.whatsmedi_person_accounts(account_id,person_id), unique(account_id,id)
);
create table public.whatsmedi_journeys (
 id uuid primary key default gen_random_uuid(), account_id uuid not null, person_id uuid not null,
 contact_id uuid not null, conversation_id uuid not null references public.conversations(id),
 need_id uuid, definition_code text not null default 'care_request' references public.whatsmedi_journey_definitions(code),
 definition_version integer not null default 1, owner_user_id uuid not null references auth.users(id),
 state text not null default 'CREATED' check(state in ('CREATED','INTAKE','NEED_IDENTIFIED','SERVICE_SELECTED','ACTION_PENDING','ACTION_COMPLETED','ACTION_FAILED','FOLLOW_UP_DUE','FOLLOW_UP_COMPLETED','OUTCOME_RECORDED','CLOSED')),
 service_id uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(account_id,person_id) references public.whatsmedi_person_accounts(account_id,person_id),
 foreign key(account_id,contact_id) references public.contacts(account_id,id),
 foreign key(account_id,need_id) references public.whatsmedi_needs(account_id,id),
 foreign key(account_id,service_id) references public.whatsmedi_services(account_id,id), unique(account_id,id)
);
create table public.whatsmedi_journey_steps (
 id uuid primary key default gen_random_uuid(), account_id uuid not null, journey_id uuid not null,
 state text not null, owner_user_id uuid not null references auth.users(id),
 completed_at timestamptz not null default now(), evidence jsonb not null default '{}',
 foreign key(account_id,journey_id) references public.whatsmedi_journeys(account_id,id), unique(journey_id,state)
);
create table public.whatsmedi_operational_commands (
 account_id uuid not null references public.accounts(id), command_key text not null check(length(command_key) between 8 and 200),
 actor_id uuid not null references auth.users(id), operation text not null, payload jsonb not null,
 result jsonb not null, created_at timestamptz not null default now(), primary key(account_id,command_key)
);
create table public.whatsmedi_consent_evidence (
 id uuid primary key default gen_random_uuid(), account_id uuid not null references public.accounts(id),
 authorization_id uuid not null references public.whatsmedi_person_authorizations(id),
 captured_by uuid not null references auth.users(id), channel text not null check(length(trim(channel))>0),
 evidence_reference text not null check(length(trim(evidence_reference))>0),
 operation text not null check(operation in ('grant','revoke')), created_at timestamptz not null default now()
);
alter table public.whatsmedi_crm_actions add column journey_id uuid references public.whatsmedi_journeys(id), add column owner_user_id uuid references auth.users(id);
alter table public.whatsmedi_appointments add column journey_id uuid references public.whatsmedi_journeys(id);
alter table public.whatsmedi_follow_ups add column journey_id uuid references public.whatsmedi_journeys(id), add column owner_user_id uuid references auth.users(id);
alter table public.whatsmedi_outcomes add column journey_id uuid references public.whatsmedi_journeys(id);
create unique index on public.whatsmedi_appointments(journey_id) where journey_id is not null;
create unique index on public.whatsmedi_follow_ups(journey_id) where journey_id is not null;
create unique index on public.whatsmedi_outcomes(journey_id) where journey_id is not null;
create table public.whatsmedi_journey_communications (
 id uuid primary key default gen_random_uuid(), account_id uuid not null, journey_id uuid not null,
 conversation_id uuid not null references public.conversations(id), content text not null check(length(trim(content))>0),
 purpose text not null check(purpose in ('care_coordination','follow_up')),
 status text not null default 'queued' check(status in ('queued','sending','sent','failed','uncertain')),
 message_id uuid references public.messages(id), error_code text, created_at timestamptz not null default now(),
 foreign key(account_id,journey_id) references public.whatsmedi_journeys(account_id,id), unique(account_id,id)
);

-- New tables and previously exposed CRM transaction tables have no client write policy.
-- All writes below require a server-authenticated actor and recheck current membership.
do $$ declare t text; begin
 foreach t in array array['organisations','clinics','providers','provider_clinics','digital_clinics','trial_entitlements','services','journey_definitions','needs','journeys','journey_steps','operational_commands','consent_evidence','journey_communications','crm_actions','appointments','follow_ups','outcomes'] loop
 execute format('alter table public.whatsmedi_%I enable row level security',t);
 execute format('revoke all on public.whatsmedi_%I from anon, authenticated',t);
 execute format('grant all on public.whatsmedi_%I to service_role',t);
 end loop;
end $$;

create function public.whatsmedi_require_operator(p_account uuid,p_actor uuid,p_owner boolean default false)
returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
 if not exists(select 1 from public.profiles p join public.accounts a on a.id=p.account_id
 where p.user_id=p_actor and p.account_id=p_account and p.account_role::text in ('owner','admin','agent')
 and (not p_owner or (p.account_role::text='owner' and a.owner_user_id=p_actor)))
 then raise exception 'Account role denied' using errcode='42501'; end if;
end $$;

create function public.whatsmedi_require_consent(p_account uuid,p_person uuid,p_actor uuid,p_purpose text)
returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 perform 1 from public.whatsmedi_person_authorizations where account_id=p_account and person_id=p_person
 and actor_type='provider' and actor_id=p_actor::text and purpose=p_purpose and status='active'
 and (expires_at is null or expires_at>now()) for share;
 if not found then raise exception 'Active purpose consent required' using errcode='42501'; end if;
end $$;

create function public.whatsmedi_operate(p_account uuid,p_actor uuid,p_key text,p_operation text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 prior public.whatsmedi_operational_commands%rowtype; j public.whatsmedi_journeys%rowtype;
 contact public.contacts%rowtype; provider public.whatsmedi_providers%rowtype;
 service public.whatsmedi_services%rowtype; person uuid; conversation uuid; organisation uuid; clinic uuid;
 resource uuid; appointment uuid; followup uuid; task uuid; target text; v_phone text; verified_at timestamptz;
 result jsonb; evidence jsonb; subject uuid; owner_id uuid; from_state text; consent_id uuid;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,p_operation='provision');
 if p_key is null or length(p_key) not between 8 and 200 or jsonb_typeof(p_payload)<>'object' then
 raise exception 'Command key and object payload required' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_account::text||':'||p_key,0));
 select * into prior from public.whatsmedi_operational_commands where account_id=p_account and command_key=p_key;
 if found then
 if prior.actor_id<>p_actor or prior.operation<>p_operation or prior.payload<>p_payload then
 raise exception 'Idempotency key payload conflict' using errcode='23505'; end if;
 return prior.result;
 end if;
 evidence:=jsonb_build_object('actorId',p_actor,'commandKey',p_key,'source','staff_recorded','externalConfirmation',false);
 if p_operation='provision' then
  select u.phone,u.phone_confirmed_at into v_phone,verified_at from auth.users u where u.id=p_actor;
  if nullif(v_phone,'') is null or verified_at is null then raise exception 'Verified mobile required' using errcode='42501'; end if;
  if nullif(trim(p_payload->>'clinicName'),'') is null or nullif(trim(p_payload->>'organisationName'),'') is null or nullif(trim(p_payload->>'displayName'),'') is null then raise exception 'Provider, organisation and clinic names required' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('provider:'||p_account::text,0));
  select * into provider from public.whatsmedi_providers where account_id=p_account and user_id=p_actor;
  if provider.id is not null then
   select clinic_id into clinic from public.whatsmedi_provider_clinics where provider_id=provider.id and role='owner';
   person:=provider.person_id;
  else
   v_phone:=regexp_replace(v_phone,'[^0-9]','','g');
   select * into contact from public.contacts where account_id=p_account and regexp_replace(contacts.phone,'[^0-9]','','g')=v_phone limit 1;
   if contact.id is null then
    insert into public.contacts(account_id,user_id,name,phone) values(p_account,p_actor,p_payload->>'displayName',v_phone) returning * into contact;
   end if;
   select r.person_id into person from public.resolve_whatsmedi_identity(p_account,contact.id,v_phone,null,p_payload->>'displayName','manual') r;
   insert into public.whatsmedi_person_accounts(account_id,person_id) values(p_account,person) on conflict do nothing;
   insert into public.whatsmedi_organisations(account_id,name) values(p_account,p_payload->>'organisationName') returning id into organisation;
   insert into public.whatsmedi_clinics(account_id,organisation_id,name) values(p_account,organisation,p_payload->>'clinicName') returning id into clinic;
   insert into public.whatsmedi_providers(account_id,person_id,user_id,verified_phone,mobile_verified_at)
    values(p_account,person,p_actor,v_phone,verified_at) returning * into provider;
   insert into public.whatsmedi_provider_clinics values(p_account,provider.id,clinic,'owner');
   insert into public.whatsmedi_digital_clinics(account_id,clinic_id,crm_status,caredesk_status) values(p_account,clinic,'active','active');
   insert into public.whatsmedi_trial_entitlements(account_id,product,ends_at) values(p_account,'digital_clinic',now()+interval '15 days');
  end if;
  result:=jsonb_build_object('providerId',provider.id,'personId',person,'clinicId',clinic,'accountId',p_account,'professionalVerification','not_verified');
 elsif p_operation='service' then
  perform public.whatsmedi_require_operator(p_account,p_actor,true);
  insert into public.whatsmedi_services(account_id,provider_id,clinic_id,name)
  values(p_account,(p_payload->>'providerId')::uuid,(p_payload->>'clinicId')::uuid,p_payload->>'name') returning id into resource;
  result:=jsonb_build_object('serviceId',resource);
 elsif p_operation='entry' then
  v_phone:=regexp_replace(coalesce(p_payload->>'phone',''),'[^0-9]','','g');
  if length(v_phone) not between 7 and 15 or nullif(trim(p_payload->>'name'),'') is null then raise exception 'Patient name and phone required' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('entry:'||p_account::text||':'||v_phone,0));
  select * into contact from public.contacts where account_id=p_account and regexp_replace(contacts.phone,'[^0-9]','','g')=v_phone limit 1;
  if contact.id is null then
   insert into public.contacts(account_id,user_id,name,phone) values(p_account,p_actor,p_payload->>'name',v_phone) returning * into contact;
  end if;
  select r.person_id into person from public.resolve_whatsmedi_identity(p_account,contact.id,v_phone,null,p_payload->>'name','manual') r;
  insert into public.whatsmedi_person_accounts(account_id,person_id) values(p_account,person) on conflict do nothing;
  select id into conversation from public.conversations where account_id=p_account and contact_id=contact.id limit 1;
  if conversation is null then
   insert into public.conversations(account_id,user_id,contact_id) values(p_account,p_actor,contact.id) returning id into conversation;
  end if;
  insert into public.whatsmedi_journeys(account_id,person_id,contact_id,conversation_id,owner_user_id)
  values(p_account,person,contact.id,conversation,p_actor) returning * into j;
  insert into public.whatsmedi_journey_steps(account_id,journey_id,state,owner_user_id,evidence) values(p_account,j.id,'CREATED',p_actor,evidence);
  result:=jsonb_build_object('journeyId',j.id,'personId',person,'contactId',contact.id,'conversationId',conversation,'state',j.state);
 elsif p_operation in ('consent','revoke') then
  person:=(p_payload->>'personId')::uuid;
  if not exists(select 1 from public.whatsmedi_person_accounts where account_id=p_account and person_id=person) then raise exception 'Person outside account' using errcode='42501'; end if;
  if nullif(trim(p_payload->>'evidenceReference'),'') is null or nullif(trim(p_payload->>'channel'),'') is null then raise exception 'Consent capture provenance required' using errcode='22023'; end if;
  if p_operation='consent' then
   insert into public.whatsmedi_person_authorizations(account_id,person_id,actor_type,actor_id,purpose,relationship,expires_at)
    values(p_account,person,'provider',p_actor::text,p_payload->>'purpose','recorded_patient_consent',(p_payload->>'expiresAt')::timestamptz)
   on conflict(account_id,person_id,actor_type,actor_id,purpose) do update set status='active',granted_at=now(),expires_at=excluded.expires_at returning id into consent_id;
  else
   update public.whatsmedi_person_authorizations set status='revoked' where account_id=p_account and person_id=person and actor_type='provider' and actor_id=p_actor::text and purpose=p_payload->>'purpose' returning id into consent_id;
   if consent_id is null then raise exception 'Consent grant not found' using errcode='22023'; end if;
  end if;
  insert into public.whatsmedi_consent_evidence(account_id,authorization_id,captured_by,channel,evidence_reference,operation)
   values(p_account,consent_id,p_actor,p_payload->>'channel',p_payload->>'evidenceReference',case when p_operation='consent' then 'grant' else 'revoke' end);
  result:=jsonb_build_object('authorizationId',consent_id,'status',case when p_operation='consent' then 'active' else 'revoked' end);
 elsif p_operation in ('transition','communicate','communication_claim','communication_result') then
  select * into j from public.whatsmedi_journeys where account_id=p_account and id=(p_payload->>'journeyId')::uuid for update;
  if j.id is null then raise exception 'Journey outside account' using errcode='42501'; end if;
  person:=j.person_id;
  perform public.whatsmedi_require_consent(p_account,person,p_actor,'care_coordination');
  if p_operation='transition' then
   target:=p_payload->>'state'; from_state:=j.state;
   if target is null or not ((j.state='CREATED' and target='INTAKE') or (j.state='INTAKE' and target='NEED_IDENTIFIED') or
    (j.state='NEED_IDENTIFIED' and target='SERVICE_SELECTED') or (j.state='SERVICE_SELECTED' and target='ACTION_PENDING') or
    (j.state='ACTION_PENDING' and target in ('ACTION_COMPLETED','ACTION_FAILED')) or
    (j.state in ('ACTION_COMPLETED','ACTION_FAILED') and target='FOLLOW_UP_DUE') or
    (j.state='FOLLOW_UP_DUE' and target='FOLLOW_UP_COMPLETED') or (j.state='FOLLOW_UP_COMPLETED' and target='OUTCOME_RECORDED') or
    (j.state='OUTCOME_RECORDED' and target='CLOSED')) then raise exception 'Invalid journey transition' using errcode='22023'; end if;
   if target='INTAKE' then
    owner_id:=coalesce((p_payload->>'ownerUserId')::uuid,p_actor);
    perform public.whatsmedi_require_operator(p_account,owner_id);
    update public.whatsmedi_journeys set owner_user_id=owner_id where id=j.id;
    insert into public.whatsmedi_crm_actions(account_id,contact_id,journey_id,owner_user_id,action_type,title,status)
     values(p_account,j.contact_id,j.id,owner_id,'care_request','Coordinate care request','in_progress');
   elsif target='NEED_IDENTIFIED' then
    insert into public.whatsmedi_needs(account_id,person_id,description,source,created_by)
     values(p_account,person,p_payload->>'description','staff_recorded',p_actor) returning id into resource;
    update public.whatsmedi_journeys set need_id=resource where id=j.id;
   elsif target='SERVICE_SELECTED' then
    select s.* into service from public.whatsmedi_services s join public.whatsmedi_providers p on p.id=s.provider_id
     join public.whatsmedi_digital_clinics d on d.clinic_id=s.clinic_id
     join public.whatsmedi_trial_entitlements e on e.account_id=s.account_id and e.product='digital_clinic'
     where s.account_id=p_account and s.id=(p_payload->>'serviceId')::uuid and s.active and p.active
     and d.crm_status='active' and d.caredesk_status='active' and e.status='active' and e.ends_at>now();
    if service.id is null then raise exception 'Operational service required' using errcode='22023'; end if;
    update public.whatsmedi_journeys set service_id=service.id where id=j.id;
   elsif target='ACTION_PENDING' then
    perform public.whatsmedi_require_consent(p_account,person,p_actor,'appointment_booking');
    select * into service from public.whatsmedi_services where id=j.service_id and account_id=p_account and active;
    if service.id is null then raise exception 'Active service required' using errcode='22023'; end if;
    insert into public.whatsmedi_appointments(account_id,contact_id,person_id,provider_id,journey_id,appointment_type,scheduled_at,metadata)
     values(p_account,j.contact_id,person,service.provider_id,j.id,service.name,(p_payload->>'scheduledAt')::timestamptz,evidence||jsonb_build_object('bookingState','pending','serviceId',service.id)) returning id into resource;
   elsif target in ('ACTION_COMPLETED','ACTION_FAILED') then
    if nullif(trim(p_payload->>'evidenceReference'),'') is null then raise exception 'Attributable action result required' using errcode='22023'; end if;
    update public.whatsmedi_appointments set status=case when target='ACTION_COMPLETED' then 'completed' else 'cancelled' end,
     metadata=metadata||evidence||jsonb_build_object('operationalResult',target,'evidenceReference',p_payload->>'evidenceReference'),updated_at=now() where account_id=p_account and journey_id=j.id;
   elsif target='FOLLOW_UP_DUE' then
    perform public.whatsmedi_require_consent(p_account,person,p_actor,'follow_up');
    select id into appointment from public.whatsmedi_appointments where account_id=p_account and journey_id=j.id;
    select id into task from public.whatsmedi_crm_actions where account_id=p_account and journey_id=j.id;
    insert into public.whatsmedi_follow_ups(account_id,contact_id,person_id,journey_id,owner_user_id,crm_action_id,appointment_id,follow_up_type,scheduled_at,metadata)
     values(p_account,j.contact_id,person,j.id,j.owner_user_id,task,appointment,'care_follow_up',(p_payload->>'scheduledAt')::timestamptz,evidence) returning id into resource;
   elsif target='FOLLOW_UP_COMPLETED' then
    perform public.whatsmedi_require_consent(p_account,person,p_actor,'follow_up');
    if nullif(trim(p_payload->>'evidenceReference'),'') is null then raise exception 'Follow-up completion evidence required' using errcode='22023'; end if;
    update public.whatsmedi_follow_ups set status='completed',completed_at=now(),updated_at=now(),metadata=metadata||evidence||jsonb_build_object('evidenceReference',p_payload->>'evidenceReference') where account_id=p_account and journey_id=j.id;
   elsif target='OUTCOME_RECORDED' then
    select id into appointment from public.whatsmedi_appointments where account_id=p_account and journey_id=j.id;
    select id into followup from public.whatsmedi_follow_ups where account_id=p_account and journey_id=j.id and status='completed';
    if followup is null then raise exception 'Completed follow-up required' using errcode='22023'; end if;
    insert into public.whatsmedi_outcomes(account_id,contact_id,person_id,journey_id,appointment_id,follow_up_id,outcome_type,result,metadata)
     values(p_account,j.contact_id,person,j.id,appointment,followup,'care_request',p_payload->>'result',evidence) returning id into resource;
    update public.whatsmedi_crm_actions set status='completed',completed_at=now(),updated_at=now() where account_id=p_account and journey_id=j.id;
   end if;
   update public.whatsmedi_journeys set state=target,updated_at=now() where id=j.id;
   insert into public.whatsmedi_journey_steps(account_id,journey_id,state,owner_user_id,evidence) values(p_account,j.id,target,p_actor,evidence||jsonb_build_object('fromState',from_state,'evidenceReference',p_payload->>'evidenceReference'));
   result:=jsonb_build_object('journeyId',j.id,'state',target,'resourceId',resource);
  elsif p_operation='communicate' then
   perform public.whatsmedi_require_consent(p_account,person,p_actor,p_payload->>'purpose');
   insert into public.whatsmedi_journey_communications(account_id,journey_id,conversation_id,content,purpose)
    values(p_account,j.id,j.conversation_id,p_payload->>'content',p_payload->>'purpose') returning id into resource;
   result:=jsonb_build_object('communicationId',resource,'status','queued');
  elsif p_operation='communication_claim' then
   perform public.whatsmedi_require_consent(p_account,person,p_actor,(select purpose from public.whatsmedi_journey_communications where account_id=p_account and journey_id=j.id and id=(p_payload->>'communicationId')::uuid));
   update public.whatsmedi_journey_communications set status='sending' where account_id=p_account and journey_id=j.id and id=(p_payload->>'communicationId')::uuid and status='queued' returning id into resource;
   if resource is null then raise exception 'Communication already claimed or unavailable' using errcode='23505'; end if;
   select to_jsonb(c) into result from public.whatsmedi_journey_communications c where id=resource;
  else
   target:=p_payload->>'status';
   if target not in ('sent','failed','uncertain') then raise exception 'Invalid communication result' using errcode='22023'; end if;
   if target='sent' and not exists(select 1 from public.messages m join public.conversations c on c.id=m.conversation_id where m.id=(p_payload->>'messageId')::uuid and c.account_id=p_account and c.id=j.conversation_id and m.sender_type='agent' and m.status in ('sent','delivered','read')) then raise exception 'Canonical sent message required' using errcode='22023'; end if;
   update public.whatsmedi_journey_communications set status=target,message_id=(p_payload->>'messageId')::uuid,error_code=p_payload->>'errorCode' where account_id=p_account and journey_id=j.id and id=(p_payload->>'communicationId')::uuid and status='sending' returning id into resource;
   if resource is null then raise exception 'Claimed communication required' using errcode='22023'; end if;
   result:=jsonb_build_object('communicationId',resource,'status',target);
  end if;
 else raise exception 'Unknown operation' using errcode='22023';
 end if;
 if person is not null then
  insert into public.whatsmedi_health_events(account_id,person_id,event_type,title,metadata,source,recorded_by,occurred_at)
   values(p_account,person,'gate2.'||p_operation,coalesce(target,p_operation),evidence||result||jsonb_build_object('journeyId',j.id),'system_recorded',p_actor,now());
 end if;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(p_account,p_key,'gate2.'||p_operation,evidence||result||jsonb_build_object('personId',person,'journeyId',j.id,'authorization','current_account_role','result','committed'));
 insert into public.whatsmedi_operational_commands values(p_account,p_key,p_actor,p_operation,p_payload,result,now());
 return result;
end $$;

create function public.whatsmedi_patient_360(p_account uuid,p_actor uuid,p_person uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare result jsonb;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor);
 perform public.whatsmedi_require_consent(p_account,p_person,p_actor,'care_coordination');
 if not exists(select 1 from public.whatsmedi_person_accounts where account_id=p_account and person_id=p_person) then raise exception 'Person outside account' using errcode='42501'; end if;
 select jsonb_build_object('person',(select to_jsonb(p) from public.whatsmedi_persons p where id=p_person),
 'contacts',coalesce((select jsonb_agg(to_jsonb(c)) from public.contacts c join public.whatsmedi_wacrm_contact_mappings m on m.wacrm_contact_id=c.id and m.account_id=c.account_id where m.person_id=p_person and m.account_id=p_account),'[]'::jsonb),
 'journeys',coalesce((select jsonb_agg(to_jsonb(j) order by j.created_at) from public.whatsmedi_journeys j where account_id=p_account and person_id=p_person),'[]'::jsonb),
 'needs',coalesce((select jsonb_agg(to_jsonb(n)) from public.whatsmedi_needs n where account_id=p_account and person_id=p_person),'[]'::jsonb),
 'steps',coalesce((select jsonb_agg(to_jsonb(s) order by s.completed_at) from public.whatsmedi_journey_steps s join public.whatsmedi_journeys j on j.id=s.journey_id where j.account_id=p_account and j.person_id=p_person),'[]'::jsonb),
 'tasks',coalesce((select jsonb_agg(to_jsonb(t)) from public.whatsmedi_crm_actions t join public.whatsmedi_journeys j on j.id=t.journey_id where j.account_id=p_account and j.person_id=p_person),'[]'::jsonb),
 'appointments',coalesce((select jsonb_agg(to_jsonb(a)) from public.whatsmedi_appointments a where account_id=p_account and person_id=p_person),'[]'::jsonb),
 'followUps',coalesce((select jsonb_agg(to_jsonb(f)) from public.whatsmedi_follow_ups f where account_id=p_account and person_id=p_person),'[]'::jsonb),
 'outcomes',coalesce((select jsonb_agg(to_jsonb(o)) from public.whatsmedi_outcomes o where account_id=p_account and person_id=p_person),'[]'::jsonb),
 'communications',coalesce((select jsonb_agg(to_jsonb(c)) from public.whatsmedi_journey_communications c join public.whatsmedi_journeys j on j.id=c.journey_id where j.account_id=p_account and j.person_id=p_person),'[]'::jsonb),
 'timeline',coalesce((select jsonb_agg(to_jsonb(e) order by e.occurred_at,e.id) from public.whatsmedi_health_events e where account_id=p_account and person_id=p_person),'[]'::jsonb),
 'audit',coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at,a.id) from public.whatsmedi_ai_audit a where account_id=p_account and metadata->>'personId'=p_person::text),'[]'::jsonb)) into result;
 return result;
end $$;

revoke all on function public.whatsmedi_require_operator(uuid,uuid,boolean), public.whatsmedi_require_consent(uuid,uuid,uuid,text), public.whatsmedi_operate(uuid,uuid,text,text,jsonb), public.whatsmedi_patient_360(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.whatsmedi_require_operator(uuid,uuid,boolean), public.whatsmedi_require_consent(uuid,uuid,uuid,text), public.whatsmedi_operate(uuid,uuid,text,text,jsonb), public.whatsmedi_patient_360(uuid,uuid,uuid) to service_role;
notify pgrst,'reload schema';
commit;

