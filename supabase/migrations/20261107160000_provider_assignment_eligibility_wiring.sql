begin;

-- Capture the canonical match provenance at the authoritative assignment write.
create or replace function public.create_whatsmedi_gate5_appointment(p_execution_id uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare e public.whatsmedi_action_executions; ctx jsonb; a public.whatsmedi_supply_slots; answer jsonb; mid uuid;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
 select * into strict e from public.whatsmedi_action_executions where id=p_execution_id for update;
 if e.status<>'executing' or e.request->'input'->>'workflow' is distinct from 'gate5' then raise exception 'Governed Gate 5 claim required' using errcode='42501'; end if;
 mid:=(e.request->'input'->>'matchId')::uuid;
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
 insert into public.whatsmedi_provider_requests(id,appointment_id,match_id,slot_id,provider_id,account_id,person_id,state,reservation_expires_at,correlation_id,eligibility_provenance)
 values(e.id,e.id,mid,a.id,(ctx->>'providerId')::uuid,e.account_id,e.person_id,'reserved',least(now()+interval '15 minutes',a.starts_at),e.correlation_id,
   ctx || jsonb_build_object('decision','ELIGIBLE','reason','eligible','evaluatedAt',now(),'assignmentRequestId',e.id,'assignmentProviderId',ctx->>'providerId'));
 update public.whatsmedi_appointments set metadata=metadata||jsonb_build_object('gate','5','bookingState','reserved','matchId',mid,'serviceId',ctx->>'serviceId') where id=e.id;
 return answer;
end $$;

-- Preserve the original assignment evidence and attach a traceable provider failure event.
create or replace function public.whatsmedi_provider_decide(p_account uuid,p_actor uuid,p_request uuid,p_key text,p_version integer,p_state text,p_evidence text) returns jsonb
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
 if p_state='accepted' and r.reservation_expires_at<=now() then raise exception 'Reservation expired' using errcode='23505'; end if;
 if nullif(trim(p_evidence),'') is null then raise exception 'Attributable provider evidence required' using errcode='22023'; end if;
 update public.whatsmedi_provider_requests set state=p_state,version=version+1,updated_at=now() where id=r.id;
 update public.whatsmedi_appointments set status=case p_state when 'accepted' then 'confirmed' when 'completed' then 'completed' else 'cancelled' end,
 metadata=metadata||jsonb_build_object('bookingState',p_state,'providerStatus',p_state,'providerActor',p_actor,'providerEvidence',p_evidence),updated_at=now() where id=r.appointment_id and account_id=r.account_id;
 insert into public.whatsmedi_health_events(account_id,person_id,event_type,title,metadata,source,source_reference,verification_status,occurred_at,recorded_by)
 values(r.account_id,r.person_id,'provider_operational_state','Provider request '||p_state,
 jsonb_build_object('gate','5','requestId',r.id,'executionId',r.id,'providerId',r.provider_id,'providerActor',p_actor,'providerState',p_state,'version',r.version+1,'correlationId',r.correlation_id,'evidenceReference',p_evidence,'fulfilmentIndependentlyVerified',false),
 'provider_entered',r.id::text,'verified',now(),p_actor) returning id into event_id;
 if p_state in ('rejected','failed','cancelled') then
   update public.whatsmedi_provider_requests set recovery_provenance=jsonb_build_object('recoveryEventId',event_id,'previousProviderId',r.provider_id,'recoveryReason',p_state,'triggeringSourceEvent','provider_decide','evaluatedAt',now(),'replacementAssignmentPending',true) where id=r.id;
 end if;
 result:=jsonb_build_object('requestId',r.id,'state',p_state,'version',r.version+1,'eventId',event_id,'actorId',p_actor,'correlationId',r.correlation_id);
 insert into public.whatsmedi_operational_commands(account_id,command_key,actor_id,operation,payload,result) values(p_account,p_key,p_actor,'provider.decide',payload,result);
 return result;
end $$;

create or replace function public.whatsmedi_provider_inbox(p_account uuid,p_actor uuid,p_provider uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare result jsonb;
begin
 perform public.whatsmedi_supply_owner(p_account,p_actor,p_provider);
 select coalesce(jsonb_agg(jsonb_build_object(
   'requestId',r.id,'state',r.state,'version',r.version,'reservationExpiresAt',r.reservation_expires_at,
   'reservationExpired',r.state='reserved' and r.reservation_expires_at<=now(),'correlationId',r.correlation_id,
   'serviceId',a.service_id,'startsAt',a.starts_at,'endsAt',a.ends_at,'timezone',a.timezone,
   'eligibilityProvenance',coalesce(r.eligibility_provenance,jsonb_build_object('decision','UNKNOWN_HISTORICAL')),
   'recoveryProvenance',r.recovery_provenance
 ) order by r.created_at),'[]') into result
 from public.whatsmedi_provider_requests r join public.whatsmedi_supply_slots a on a.id=r.slot_id
 where r.provider_id=p_provider
 and exists(select 1 from public.whatsmedi_action_executions e where e.id=r.id and e.status='completed' and e.result->>'status'='completed')
 and exists(select 1 from public.whatsmedi_person_accounts pa where pa.account_id=r.account_id and pa.person_id=r.person_id and pa.status='active')
 and exists(select 1 from public.whatsmedi_person_authorizations c where c.account_id=r.account_id and c.person_id=r.person_id and c.actor_type='patient' and c.actor_id=r.person_id::text and c.relationship='self' and c.purpose='appointment_booking' and c.status='active' and c.granted_at<=now() and (c.expires_at is null or c.expires_at>now()));
 return result;
end $$;

commit;
