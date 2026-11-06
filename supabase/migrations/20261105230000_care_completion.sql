-- Local/forward-only canonical care completion boundary.
begin;

create table if not exists public.whatsmedi_care_completions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  intent_id uuid not null references public.whatsmedi_healthcare_intents(id),
  match_id uuid not null references public.whatsmedi_marketplace_matches(id),
  provider_id uuid not null,
  service_id uuid not null,
  appointment_id uuid not null references public.whatsmedi_appointments(id),
  provider_request_id uuid not null unique references public.whatsmedi_provider_requests(id),
  action_execution_id uuid not null references public.whatsmedi_action_executions(id),
  performed_at timestamptz,
  completed_at timestamptz not null default now(),
  completion_status text not null check (completion_status = 'completed'),
  verification_status text not null check (verification_status in ('provider_asserted','seeker_confirmed','evidence_verified','disputed')),
  source text not null,
  provider_actor_id uuid not null references auth.users(id),
  causation_event_id uuid not null references public.whatsmedi_health_events(id),
  idempotency_key text not null,
  confirmed_by uuid references auth.users(id),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(account_id, idempotency_key),
  foreign key(account_id, person_id) references public.whatsmedi_person_accounts(account_id, person_id),
  foreign key(account_id, appointment_id) references public.whatsmedi_appointments(account_id, id),
  foreign key(provider_request_id) references public.whatsmedi_provider_requests(id),
  check ((verification_status = 'seeker_confirmed') = (confirmed_by is not null and confirmed_at is not null))
);
alter table public.whatsmedi_care_completions enable row level security;
alter table public.whatsmedi_care_completions add column if not exists match_id uuid references public.whatsmedi_marketplace_matches(id);
alter table public.whatsmedi_care_completions add column if not exists updated_at timestamptz not null default now();
revoke all on table public.whatsmedi_care_completions from public, anon, authenticated;
grant all on table public.whatsmedi_care_completions to service_role;

create or replace function public.whatsmedi_care_complete(
  p_account uuid, p_actor uuid, p_request uuid, p_intent uuid,
  p_key text, p_performed_at timestamptz, p_evidence text
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare r public.whatsmedi_provider_requests; a public.whatsmedi_appointments; x public.whatsmedi_action_executions; i public.whatsmedi_healthcare_intents; e public.whatsmedi_health_events; c public.whatsmedi_care_completions;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
  if nullif(trim(p_key),'') is null or nullif(trim(p_evidence),'') is null then raise exception 'Completion evidence and idempotency key required' using errcode='22023'; end if;
  select * into strict r from public.whatsmedi_provider_requests where id=p_request and account_id=p_account for update;
  if r.state <> 'completed' then raise exception 'Completed provider request required' using errcode='42501'; end if;
  select * into strict a from public.whatsmedi_appointments where id=r.appointment_id and account_id=p_account for share;
  if a.status <> 'completed' then raise exception 'Completed appointment required' using errcode='42501'; end if;
  select * into strict x from public.whatsmedi_action_executions where id=r.id and account_id=p_account;
  if x.status <> 'completed' then raise exception 'Completed action required' using errcode='42501'; end if;
  select * into strict i from public.whatsmedi_healthcare_intents where id=p_intent and account_id=p_account for share;
  if i.care_recipient_id <> r.person_id or i.matched_provider_id <> r.provider_id or i.matched_service_id <> (select service_id from public.whatsmedi_supply_slots where id=r.slot_id) then raise exception 'Completion lineage mismatch' using errcode='42501'; end if;
  select * into c from public.whatsmedi_care_completions where account_id=p_account and idempotency_key=p_key;
  if c.id is not null then return to_jsonb(c); end if;
  select * into strict e from public.whatsmedi_health_events where id=(select id from public.whatsmedi_health_events where account_id=p_account and source_reference=r.id::text and event_type='provider_operational_state' order by occurred_at desc limit 1);
  insert into public.whatsmedi_care_completions(account_id,person_id,intent_id,provider_id,service_id,appointment_id,provider_request_id,action_execution_id,performed_at,completion_status,verification_status,source,provider_actor_id,causation_event_id,idempotency_key)
  -- The provider transition timestamp is completion time, not a trustworthy
  -- service-performance timestamp. Preserve performed_at as NULL unless a
  -- future authoritative fulfilment boundary supplies it.
  values(p_account,r.person_id,p_intent,r.match_id,r.provider_id,(select service_id from public.whatsmedi_supply_slots where id=r.slot_id),r.appointment_id,r.id,r.id,null,'completed','provider_asserted','provider_entered',p_actor,e.id,p_key) returning * into c;
  update public.whatsmedi_healthcare_intents set journey_status='COMPLETED', updated_at=now() where id=p_intent and account_id=p_account;
  return to_jsonb(c);
end $$;

create or replace function public.whatsmedi_care_confirm(
  p_account uuid, p_actor uuid, p_completion uuid, p_key text, p_confirm boolean
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare c public.whatsmedi_care_completions; b public.whatsmedi_seeker_person_bindings;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
  select * into strict c from public.whatsmedi_care_completions where id=p_completion and account_id=p_account for update;
  select * into b from public.whatsmedi_seeker_person_bindings where account_id=p_account and person_id=c.person_id and user_id=p_actor and relationship='self' and status='active';
  if b.id is null then raise exception 'Active seeker binding required' using errcode='42501'; end if;
  if p_confirm then update public.whatsmedi_care_completions set verification_status='seeker_confirmed',confirmed_by=p_actor,confirmed_at=coalesce(confirmed_at,now()) where id=c.id returning * into c;
  else update public.whatsmedi_care_completions set verification_status='disputed' where id=c.id returning * into c; end if;
  return to_jsonb(c);
end $$;
revoke all on function public.whatsmedi_care_complete(uuid,uuid,uuid,uuid,text,timestamptz,text), public.whatsmedi_care_confirm(uuid,uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.whatsmedi_care_complete(uuid,uuid,uuid,uuid,text,timestamptz,text), public.whatsmedi_care_confirm(uuid,uuid,uuid,text,boolean) to service_role;

create or replace function public.whatsmedi_project_care_completion(p_completion uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare c public.whatsmedi_care_completions; i public.whatsmedi_healthcare_intents; ev_id uuid; key text; v_projection_key text;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
  select * into strict c from public.whatsmedi_care_completions where id=p_completion;
  select * into strict i from public.whatsmedi_healthcare_intents where id=c.intent_id and account_id=c.account_id;
  key := 'care-completion:'||c.id::text;
  insert into public.whatsmedi_healthmap_events(account_id,event_type,aggregate_id,idempotency_key,payload)
  values(c.account_id,'care_completion_verified',c.intent_id,key,jsonb_build_object('completionId',c.id,'personId',c.person_id,'providerId',c.provider_id,'serviceId',c.service_id,'intentId',c.intent_id,'appointmentId',c.appointment_id,'providerRequestId',c.provider_request_id,'completionStatus',c.completion_status,'verificationStatus',c.verification_status,'performedAt',c.performed_at,'completedAt',c.completed_at,'causationEventId',c.causation_event_id))
  on conflict (account_id,idempotency_key) do nothing returning id into ev_id;
  if not exists (select 1 from public.whatsmedi_health_events where event_type='care_completion_verified' and source_reference=c.id::text) then
    insert into public.whatsmedi_health_events(account_id,person_id,event_type,title,metadata,source,source_reference,verification_status,occurred_at,recorded_by)
    values(c.account_id,c.person_id,'care_completion_verified','Healthcare service completed',jsonb_build_object('completionId',c.id,'providerId',c.provider_id,'serviceId',c.service_id,'intentId',c.intent_id,'verificationStatus',c.verification_status),'system_recorded',c.id::text,case when c.verification_status='seeker_confirmed' then 'verified'::whatsmedi_verification_status else 'unverified'::whatsmedi_verification_status end,c.completed_at,c.confirmed_by);
  end if;
  if ev_id is not null then
    v_projection_key := i.service_geography_ref||':'||i.service_category;
    insert into public.whatsmedi_healthmap_projection(projection_key,geography_bucket,service_category,qualified_count,matched_count,unserved_count,completed_count,suppressed,suppression_reason,freshness_at)
    values(v_projection_key,i.service_geography_ref,i.service_category,1,1,0,1,false,null,now())
    on conflict (projection_key) do update set completed_count=whatsmedi_healthmap_projection.completed_count+1,unserved_count=greatest(0,whatsmedi_healthmap_projection.unserved_count-1),freshness_at=now(),updated_at=now();
  end if;
  return jsonb_build_object('completionId',c.id,'projectionEventId',coalesce(ev_id,(select id from public.whatsmedi_healthmap_events where account_id=c.account_id and idempotency_key=key)),'replayed',ev_id is null);
end $$;
revoke all on function public.whatsmedi_project_care_completion(uuid) from public,anon,authenticated;
grant execute on function public.whatsmedi_project_care_completion(uuid) to service_role;

create table if not exists public.whatsmedi_care_followups (
  id uuid primary key default gen_random_uuid(), account_id uuid not null references public.accounts(id),
  completion_id uuid not null unique references public.whatsmedi_care_completions(id), person_id uuid not null,
  status text not null check(status in ('scheduled','responded','closed')), due_at timestamptz not null,
  response jsonb, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key(account_id,person_id) references public.whatsmedi_person_accounts(account_id,person_id)
);
create table if not exists public.whatsmedi_next_best_actions (
  id uuid primary key default gen_random_uuid(), account_id uuid not null references public.accounts(id),
  completion_id uuid not null references public.whatsmedi_care_completions(id), follow_up_id uuid not null references public.whatsmedi_care_followups(id),
  person_id uuid not null, action_type text not null, reason text not null, status text not null check(status in ('current','superseded','completed')),
  created_at timestamptz not null default now(), unique(account_id,completion_id,action_type),
  foreign key(account_id,person_id) references public.whatsmedi_person_accounts(account_id,person_id)
);
alter table public.whatsmedi_care_followups enable row level security; alter table public.whatsmedi_next_best_actions enable row level security;
alter table public.whatsmedi_care_followups add column if not exists response_id uuid;
alter table public.whatsmedi_next_best_actions add column if not exists response_id uuid;
alter table public.whatsmedi_next_best_actions add column if not exists report_status text not null default 'pending';
alter table public.whatsmedi_next_best_actions add column if not exists reason_code text not null default 'REPORT_NOT_AVAILABLE_AFTER_COMPLETED_DIAGNOSTIC_SERVICE';
alter table public.whatsmedi_care_completions add column if not exists report_status text not null default 'pending';
revoke all on public.whatsmedi_care_followups,public.whatsmedi_next_best_actions from public,anon,authenticated; grant all on public.whatsmedi_care_followups,public.whatsmedi_next_best_actions to service_role;

create or replace function public.whatsmedi_care_followup_create(p_account uuid,p_actor uuid,p_completion uuid,p_key text) returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare c public.whatsmedi_care_completions; f public.whatsmedi_care_followups; n public.whatsmedi_next_best_actions;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
 select * into strict c from public.whatsmedi_care_completions where id=p_completion and account_id=p_account;
 select * into f from public.whatsmedi_care_followups where completion_id=c.id;
 if f.id is null then insert into public.whatsmedi_care_followups(account_id,completion_id,person_id,status,due_at) values(p_account,c.id,c.person_id,'scheduled',now()) returning * into f; end if;
 insert into public.whatsmedi_next_best_actions(account_id,completion_id,follow_up_id,person_id,action_type,reason,status) values(p_account,c.id,f.id,c.person_id,'obtain_report','Service completed and seeker confirmed; report is not yet available.','current') on conflict(account_id,completion_id,action_type) do update set status='current' returning * into n;
 return jsonb_build_object('followUpId',f.id,'nextBestActionId',n.id,'status',f.status,'dueAt',f.due_at,'reason',n.reason);
end $$;

create or replace function public.whatsmedi_care_followup_respond(p_account uuid,p_actor uuid,p_followup uuid,p_response jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare f public.whatsmedi_care_followups; c public.whatsmedi_care_completions;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
 select * into strict f from public.whatsmedi_care_followups where id=p_followup and account_id=p_account for update;
 select * into strict c from public.whatsmedi_care_completions where id=f.completion_id;
 if not exists(select 1 from public.whatsmedi_seeker_person_bindings where account_id=p_account and person_id=c.person_id and user_id=p_actor and relationship='self' and status='active') then raise exception 'Active seeker binding required' using errcode='42501'; end if;
 update public.whatsmedi_care_followups set status='responded',response=p_response,response_id=coalesce(response_id,gen_random_uuid()),updated_at=now() where id=f.id returning * into f;
 update public.whatsmedi_next_best_actions set response_id=f.response_id,report_status='pending',reason_code='REPORT_NOT_AVAILABLE_AFTER_COMPLETED_DIAGNOSTIC_SERVICE' where follow_up_id=f.id and status='current';
 insert into public.whatsmedi_health_events(account_id,person_id,event_type,title,metadata,source,source_reference,verification_status,occurred_at,recorded_by)
 values(p_account,c.person_id,'care_followup_responded','Post-care follow-up response',jsonb_build_object('completionId',c.id,'followUpId',f.id,'responseId',f.response_id,'reportReceived',p_response->'reportReceived','needsHelp',p_response->'needsHelp'),'system_recorded',c.id::text,'verified',now(),p_actor)
 on conflict do nothing;
 return to_jsonb(f);
end $$;
revoke all on function public.whatsmedi_care_followup_create(uuid,uuid,uuid,text),public.whatsmedi_care_followup_respond(uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.whatsmedi_care_followup_create(uuid,uuid,uuid,text),public.whatsmedi_care_followup_respond(uuid,uuid,uuid,jsonb) to service_role;

create or replace function public.whatsmedi_care_report_state(p_account uuid,p_actor uuid,p_completion uuid,p_available boolean) returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare c public.whatsmedi_care_completions; old public.whatsmedi_next_best_actions; n public.whatsmedi_next_best_actions; f public.whatsmedi_care_followups;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
 select * into strict c from public.whatsmedi_care_completions where id=p_completion and account_id=p_account for update;
 if not exists(select 1 from public.whatsmedi_providers where id=c.provider_id and account_id=p_account) then raise exception 'Provider lineage required' using errcode='42501'; end if;
 perform public.whatsmedi_supply_owner(p_account,p_actor,c.provider_id);
 if c.report_status='available' then
   select * into n from public.whatsmedi_next_best_actions where completion_id=c.id and status='current';
   return jsonb_build_object('completionId',c.id,'reportStatus','available','oldNbaId',n.id,'newNbaId',n.id,'replayed',true);
 end if;
 if not p_available then return jsonb_build_object('completionId',c.id,'reportStatus',c.report_status,'replayed',true); end if;
 update public.whatsmedi_care_completions set report_status='available',updated_at=now() where id=c.id returning * into c;
 select * into old from public.whatsmedi_next_best_actions where completion_id=c.id and status='current' for update;
 if old.id is not null then update public.whatsmedi_next_best_actions set status='superseded' where id=old.id; end if;
 select * into f from public.whatsmedi_care_followups where completion_id=c.id;
 insert into public.whatsmedi_next_best_actions(account_id,completion_id,follow_up_id,person_id,action_type,reason,status,report_status,reason_code)
 values(c.account_id,c.id,f.id,c.person_id,'review_report','Report is available for review; no clinical interpretation has been added.','current','available','REPORT_AVAILABLE_AWAITING_REVIEW')
 on conflict(account_id,completion_id,action_type) do update set status='current',report_status='available' returning * into n;
 if not exists(select 1 from public.whatsmedi_health_events where event_type='care_report_available' and source_reference=c.id::text) then
   insert into public.whatsmedi_health_events(account_id,person_id,event_type,title,metadata,source,source_reference,verification_status,occurred_at,recorded_by)
   values(c.account_id,c.person_id,'care_report_available','Report available',jsonb_build_object('completionId',c.id,'reportStatus','available','nextBestActionId',n.id),'system_recorded',c.id::text,'verified',now(),p_actor);
 end if;
 return jsonb_build_object('completionId',c.id,'reportStatus',c.report_status,'oldNbaId',old.id,'newNbaId',n.id,'replayed',false);
end $$;
revoke all on function public.whatsmedi_care_report_state(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.whatsmedi_care_report_state(uuid,uuid,uuid,boolean) to service_role;
commit;
