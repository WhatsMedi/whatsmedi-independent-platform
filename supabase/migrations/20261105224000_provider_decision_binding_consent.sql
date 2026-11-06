begin;
create or replace function public.whatsmedi_provider_decide(p_account uuid,p_actor uuid,p_request uuid,p_key text,p_version integer,p_state text,p_evidence text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare r public.whatsmedi_provider_requests; prior public.whatsmedi_operational_commands; payload jsonb; result jsonb; event_id uuid; patient_actor uuid;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
 select * into strict r from public.whatsmedi_provider_requests where id=p_request;
 perform public.whatsmedi_supply_owner(p_account,p_actor,r.provider_id);
 select (e.request->>'actorId')::uuid into patient_actor from public.whatsmedi_action_executions e where e.id=r.id;
 if patient_actor is null then raise exception 'Authenticated booking actor required' using errcode='42501'; end if;
 perform public.whatsmedi_supply_consent(r.account_id,r.person_id,patient_actor);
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
 jsonb_build_object('gate','5','requestId',r.id,'executionId',r.id,'providerId',r.provider_id,'providerActor',p_actor,'patientAuthorizationActor',patient_actor,'providerState',p_state,'version',r.version+1,'correlationId',r.correlation_id,'evidenceReference',p_evidence,'fulfilmentIndependentlyVerified',false),
 'provider_entered',r.id::text,'verified',now(),p_actor) returning id into event_id;
 result:=jsonb_build_object('requestId',r.id,'state',p_state,'version',r.version+1,'eventId',event_id,'actorId',p_actor,'patientAuthorizationActor',patient_actor,'correlationId',r.correlation_id);
 insert into public.whatsmedi_operational_commands(account_id,command_key,actor_id,operation,payload,result) values(p_account,p_key,p_actor,'provider.decide',payload,result);
 return result;
end $$;
revoke all on function public.whatsmedi_provider_decide(uuid,uuid,uuid,text,integer,text,text) from public,anon,authenticated;
grant execute on function public.whatsmedi_provider_decide(uuid,uuid,uuid,text,integer,text,text) to service_role;
commit;
