begin;
create table public.whatsmedi_provider_types(code text primary key,label text not null);
insert into public.whatsmedi_provider_types values ('DOCTOR','Doctor'),('CLINIC','Clinic'),('HOSPITAL','Hospital'),('DIAGNOSTIC_LAB','Diagnostic lab'),('PHARMACY','Pharmacy'),('HOMECARE','Homecare'),('WELLNESS','Wellness');
alter table public.whatsmedi_organisations add column provider_type text not null default 'CLINIC' references public.whatsmedi_provider_types(code);
create table public.whatsmedi_operational_roles(code text primary key,permissions text[] not null);
insert into public.whatsmedi_operational_roles values
 ('owner',array['workspace:read','operations:read','operations:write','clinical:read','clinical:write','value:read','finance:read','settings:write']),
 ('admin',array['workspace:read','operations:read','operations:write','clinical:read','clinical:write','value:read','finance:read','settings:write']),
 ('clinician',array['workspace:read','operations:read','operations:write','clinical:read','clinical:write','value:read']),
 ('front_desk',array['workspace:read','operations:read','operations:write']),
 ('nurse',array['workspace:read','operations:read','operations:write','clinical:read','clinical:write']),
 ('care_team',array['workspace:read','operations:read','operations:write','clinical:read','clinical:write']),
 ('operations',array['workspace:read','operations:read','operations:write']),
 ('accounts',array['workspace:read','value:read','finance:read']),
 ('lab_technician',array['workspace:read','operations:read']),
 ('pharmacy_staff',array['workspace:read','operations:read']);
create table public.whatsmedi_staff_roles (
 account_id uuid not null references public.accounts(id),user_id uuid not null references auth.users(id),
 role text not null references public.whatsmedi_operational_roles(code), primary key(account_id,user_id),
 check(role not in ('owner','admin'))
);
create function public.whatsmedi_permissions(p_account uuid,p_actor uuid) returns text[]
language sql security definer set search_path=pg_catalog,pg_temp as $$
 select r.permissions from public.profiles p
 left join public.whatsmedi_staff_roles s on s.account_id=p.account_id and s.user_id=p.user_id
 join public.whatsmedi_operational_roles r on r.code=case when p.account_role::text in ('owner','admin') then p.account_role::text when p.account_role::text='agent' then coalesce(s.role,'front_desk') else null end
 where p.account_id=p_account and p.user_id=p_actor;
$$;
create function public.whatsmedi_require_permission(p_account uuid,p_actor uuid,p_permission text)
returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 perform public.whatsmedi_require_operator(p_account,p_actor);
 if not coalesce(p_permission=any(public.whatsmedi_permissions(p_account,p_actor)),false) then raise exception 'Permission denied' using errcode='42501'; end if;
end $$;

-- Keep the operational command implementation single-sourced; wrap its boundary.
alter function public.whatsmedi_operate(uuid,uuid,text,text,jsonb) rename to whatsmedi_operate_transaction;
create function public.whatsmedi_operate(p_account uuid,p_actor uuid,p_key text,p_operation text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare result jsonb; existing_type text; begin
 perform public.whatsmedi_require_permission(p_account,p_actor,case
 when p_operation in ('provision','service') then 'settings:write'
 when p_operation in ('consent','revoke','transition') then 'clinical:write' else 'operations:write' end);
 if p_operation in ('service','entry','transition','communicate','communication_claim') and not exists(
  select 1 from public.whatsmedi_trial_entitlements e join public.whatsmedi_digital_clinics d on d.account_id=e.account_id
  where e.account_id=p_account and e.product='digital_clinic' and e.status='active' and e.ends_at>now() and d.crm_status='active' and d.caredesk_status='active'
 ) then raise exception 'Active Digital Clinic entitlement required' using errcode='42501'; end if;
 if p_operation='provision' and not exists(select 1 from public.whatsmedi_provider_types where code=coalesce(p_payload->>'providerType','CLINIC')) then raise exception 'Unknown provider type' using errcode='22023'; end if;
 if p_operation='provision' then
  perform pg_advisory_xact_lock(hashtextextended('provider:'||p_account::text,0));
  select provider_type into existing_type from public.whatsmedi_organisations where account_id=p_account;
  if existing_type is not null and existing_type<>coalesce(p_payload->>'providerType','CLINIC') then raise exception 'Provider classification conflict' using errcode='23505'; end if;
 end if;
 result:=public.whatsmedi_operate_transaction(p_account,p_actor,p_key,p_operation,p_payload);
 if p_operation='provision' and existing_type is null then
  -- Classification is immutable on replay; owner settings can manage future changes separately.
  update public.whatsmedi_organisations set provider_type=coalesce(p_payload->>'providerType','CLINIC') where account_id=p_account;
 end if;
 return result;
end $$;
revoke all on function public.whatsmedi_operate_transaction(uuid,uuid,text,text,jsonb) from public,anon,authenticated,service_role;
alter function public.whatsmedi_patient_360(uuid,uuid,uuid) rename to whatsmedi_patient_360_projection;
create function public.whatsmedi_patient_360(p_account uuid,p_actor uuid,p_person uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 perform public.whatsmedi_require_permission(p_account,p_actor,'clinical:read');
 return public.whatsmedi_patient_360_projection(p_account,p_actor,p_person);
end $$;
revoke all on function public.whatsmedi_patient_360_projection(uuid,uuid,uuid) from public,anon,authenticated,service_role;

create table public.whatsmedi_value_events (
 id uuid primary key default gen_random_uuid(), account_id uuid not null, organisation_id uuid not null,
 provider_id uuid, person_id uuid, journey_id uuid, operational_event_id uuid not null unique references public.whatsmedi_health_events(id),
 event_type text not null check(event_type in ('communication.sent','patient.acquired','patient.engaged','appointment.created','appointment.completed','followup.created','followup.completed','followup.automated','patient.reengaged','referral.created','transaction.completed','workflow.automated','staff_time.saved','ai.action.completed','revenue.influenced')),
 source text not null, occurred_at timestamptz not null, actor_id uuid not null references auth.users(id), correlation_id text not null,
 attribution_method text not null check(attribution_method in ('recorded_activity','platform_message')),
 value numeric, currency text, evidence jsonb not null,
 foreign key(account_id,organisation_id) references public.whatsmedi_organisations(account_id,id),
 foreign key(account_id,provider_id) references public.whatsmedi_providers(account_id,id),
 foreign key(account_id,person_id) references public.whatsmedi_person_accounts(account_id,person_id),
 foreign key(account_id,journey_id) references public.whatsmedi_journeys(account_id,id),
 check(value is null and currency is null),
 check((attribution_method='platform_message' and event_type='communication.sent') or
 (attribution_method='recorded_activity' and event_type in ('appointment.created','appointment.completed','followup.created','followup.completed')))
);
create function public.whatsmedi_attribute_event() returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare typ text; method text:='recorded_activity'; org uuid; prov uuid; journey uuid; event_id uuid;
begin
 if new.event_type='gate2.transition' then
  typ:=case new.title when 'ACTION_PENDING' then 'appointment.created' when 'ACTION_COMPLETED' then 'appointment.completed' when 'FOLLOW_UP_DUE' then 'followup.created' when 'FOLLOW_UP_COMPLETED' then 'followup.completed' end;
 elsif new.event_type='gate2.communication_result' and new.metadata->>'status'='sent' then
  if not exists(select 1 from public.whatsmedi_journey_communications c join public.messages m on m.id=c.message_id
    where c.account_id=new.account_id and c.id=(new.metadata->>'communicationId')::uuid and c.status='sent' and m.status in ('sent','delivered','read')) then return new; end if;
  typ:='communication.sent'; method:='platform_message';
 end if;
 if typ is null then return new; end if;
 journey:=(new.metadata->>'journeyId')::uuid;
 select id into org from public.whatsmedi_organisations where account_id=new.account_id;
 if org is null or journey is null then return new; end if;
 select s.provider_id into prov from public.whatsmedi_journeys j join public.whatsmedi_services s on s.id=j.service_id where j.id=journey and j.account_id=new.account_id;
 insert into public.whatsmedi_value_events(account_id,organisation_id,provider_id,person_id,journey_id,operational_event_id,event_type,source,occurred_at,actor_id,correlation_id,attribution_method,evidence)
 values(new.account_id,org,prov,new.person_id,journey,new.id,typ,'whatsmedi_health_events',new.occurred_at,new.recorded_by,new.metadata->>'commandKey',method,jsonb_build_object('healthEventId',new.id,'externalConfirmation',false))
 on conflict(operational_event_id) do nothing returning id into event_id;
 if event_id is not null then insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
 values(new.account_id,new.metadata->>'commandKey','gate2.value.created',jsonb_build_object('actorId',new.recorded_by,'valueEventId',event_id,'method',method,'journeyId',journey)); end if;
 return new;
end $$;
create trigger whatsmedi_value_attribution after insert on public.whatsmedi_health_events for each row execute function public.whatsmedi_attribute_event();

create table public.whatsmedi_provider_handoffs (
 token_hash text primary key check(length(token_hash)=64), account_id uuid not null references public.accounts(id),
 actor_id uuid not null references auth.users(id), destination text not null check(destination in ('/provider','/provider/patients','/provider/appointments','/provider/follow-ups')),
 expires_at timestamptz not null, used_at timestamptz, correlation_id text not null
);

-- Returns denials instead of raising so denial audit commits with the response.
create function public.whatsmedi_provider_experience(p_account uuid,p_actor uuid,p_action text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare perms text[]; result jsonb; org public.whatsmedi_organisations%rowtype; provider public.whatsmedi_providers%rowtype;
 trial public.whatsmedi_trial_entitlements%rowtype; digital public.whatsmedi_digital_clinics%rowtype;
 start_at timestamptz; end_at timestamptz; role_name text; required text; denied text; destination text;
 correlation text:=coalesce(p_input->>'correlationId',gen_random_uuid()::text);
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
 perms:=public.whatsmedi_permissions(p_account,p_actor);
 required:=case when p_action='ledger_financial' then 'finance:read' when p_action='ledger' then 'value:read' when p_action='assign_role' then 'settings:write' else 'workspace:read' end;
 if not coalesce(required=any(perms),false) then denied:='permission_denied'; end if;
 select * into org from public.whatsmedi_organisations where account_id=p_account;
 if org.id is null then denied:=coalesce(denied,'workspace_not_provisioned'); end if;
 if denied is null then
  select * into provider from public.whatsmedi_providers where account_id=p_account and user_id=p_actor and active;
  select * into trial from public.whatsmedi_trial_entitlements where account_id=p_account and product='digital_clinic';
  select d.* into digital from public.whatsmedi_digital_clinics d where d.account_id=p_account order by activated_at limit 1;
  select case when p.account_role::text in ('owner','admin') then p.account_role::text else coalesce(s.role,'front_desk') end into role_name
   from public.profiles p left join public.whatsmedi_staff_roles s on s.account_id=p.account_id and s.user_id=p.user_id where p.account_id=p_account and p.user_id=p_actor;
  if p_action in ('context','safe_summary') then
   result:=jsonb_build_object('providerId',provider.id,'organisationId',org.id,'organisationName',org.name,'accountId',p_account,'providerType',org.provider_type,'role',role_name,'permissions',perms,
    'digitalClinicId',digital.id,'entitlements',jsonb_build_object('digitalClinic',trial.status='active' and trial.ends_at>now(),'trialStartsAt',trial.starts_at,'trialEndsAt',trial.ends_at),
    'activatedCapabilities',case when trial.status='active' and trial.ends_at>now() then jsonb_build_object('crm',digital.crm_status='active','caredesk',digital.caredesk_status='active') else jsonb_build_object('crm',false,'caredesk',false) end,
    'counts',case when 'operations:read'=any(perms) then jsonb_build_object(
     'appointmentsToday',(select count(*) from public.whatsmedi_appointments where account_id=p_account and scheduled_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC' and scheduled_at<(date_trunc('day',now() at time zone 'UTC')+interval '1 day') at time zone 'UTC'),
     'pendingFollowUps',(select count(*) from public.whatsmedi_follow_ups where account_id=p_account and status='scheduled'),
     'openTasks',(select count(*) from public.whatsmedi_crm_actions where account_id=p_account and status in ('open','in_progress'))) else '{}'::jsonb end);
   if p_action='safe_summary' then
    if provider.id is null then denied:='provider_not_verified'; else result:=jsonb_build_object('counts',result->'counts','workspace','/provider','requiresAuthentication',true); end if;
   end if;
  elsif p_action in ('ledger','ledger_financial') then
   end_at:=now(); start_at:=case coalesce(p_input->>'period','7d') when 'today' then date_trunc('day',now() at time zone 'UTC') at time zone 'UTC' when '7d' then now()-interval '7 days' when '30d' then now()-interval '30 days' when 'trial' then trial.starts_at when 'custom' then (p_input->>'start')::timestamptz else null end;
   if p_input->>'period'='trial' then end_at:=least(now(),trial.ends_at); end if;
   if p_input->>'period'='custom' then end_at:=(p_input->>'end')::timestamptz; end if;
   if start_at is null or end_at is null or start_at>=end_at or end_at-start_at>interval '366 days' then denied:='invalid_period'; else
    select jsonb_build_object('start',start_at,'end',end_at,'metrics',jsonb_build_object(
     'patientsMessaged',count(distinct person_id) filter(where attribution_method='platform_message'),
     'appointmentsRecorded',count(*) filter(where event_type='appointment.created'),
     'appointmentsCompleted',count(*) filter(where event_type='appointment.completed'),
     'followUpsRecorded',count(*) filter(where event_type='followup.created'),
     'followUpsCompleted',count(*) filter(where event_type='followup.completed')),
     'unsupported',jsonb_build_array('patientsEngaged','newPatients','appointmentsGenerated','followupsAutomated','patientsReengaged','staffTimeSaved','aiActionsCompleted','networkReferrals','revenueInfluenced'),
     'financialMetrics',case when p_action='ledger_financial' then jsonb_build_object('status','no_attributable_evidence') else null end)
     into result from public.whatsmedi_value_events where account_id=p_account and occurred_at>=start_at and occurred_at<end_at;
   end if;
  elsif p_action='handoff_create' then
   if provider.id is null then denied:='provider_not_verified'; else
    insert into public.whatsmedi_provider_handoffs(token_hash,account_id,actor_id,destination,expires_at,correlation_id)
    values(p_input->>'tokenHash',p_account,p_actor,p_input->>'destination',now()+interval '5 minutes',correlation);
    result:=jsonb_build_object('expiresInSeconds',300,'correlationId',correlation);
   end if;
  elsif p_action='handoff_use' then
   update public.whatsmedi_provider_handoffs set used_at=now() where token_hash=p_input->>'tokenHash' and account_id=p_account and actor_id=p_actor and expires_at>now() and used_at is null returning whatsmedi_provider_handoffs.destination into destination;
   if destination is null then denied:='invalid_or_expired_handoff'; else result:=jsonb_build_object('destination',destination); end if;
  elsif p_action='assign_role' then
   if not exists(select 1 from public.profiles where account_id=p_account and user_id=(p_input->>'userId')::uuid and account_role::text='agent') then denied:='staff_membership_required'; else
    insert into public.whatsmedi_staff_roles(account_id,user_id,role) values(p_account,(p_input->>'userId')::uuid,p_input->>'role') on conflict(account_id,user_id) do update set role=excluded.role;
    result:=jsonb_build_object('assigned',true);
   end if;
  else denied:='unknown_action';
  end if;
 end if;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
 values(p_account,correlation,'gate2.provider.'||p_action,jsonb_build_object('actorId',p_actor,'permission',required,'decision',case when denied is null then 'allowed' else 'denied' end,'reason',denied));
 if denied is not null then return jsonb_build_object('denied',denied); end if;
 return result;
end $$;

do $$ declare t text; begin
 foreach t in array array['provider_types','operational_roles','staff_roles','value_events','provider_handoffs'] loop
 execute format('alter table public.whatsmedi_%I enable row level security',t);
 execute format('revoke all on public.whatsmedi_%I from anon,authenticated',t);
 execute format('grant all on public.whatsmedi_%I to service_role',t);
 end loop;
end $$;
revoke all on function public.whatsmedi_permissions(uuid,uuid),public.whatsmedi_require_permission(uuid,uuid,text),public.whatsmedi_operate(uuid,uuid,text,text,jsonb),public.whatsmedi_patient_360(uuid,uuid,uuid),public.whatsmedi_attribute_event(),public.whatsmedi_provider_experience(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.whatsmedi_permissions(uuid,uuid),public.whatsmedi_require_permission(uuid,uuid,text),public.whatsmedi_operate(uuid,uuid,text,text,jsonb),public.whatsmedi_patient_360(uuid,uuid,uuid),public.whatsmedi_provider_experience(uuid,uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;


