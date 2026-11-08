
alter table public.whatsmedi_provider_requests
  add column if not exists eligibility_provenance jsonb,
  add column if not exists recovery_provenance jsonb,
  add column if not exists root_request_id uuid,
  add column if not exists previous_request_id uuid,
  add column if not exists rematch_sequence integer not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname='whatsmedi_provider_requests_root_request_fk'
  ) then
    alter table public.whatsmedi_provider_requests
      add constraint whatsmedi_provider_requests_root_request_fk
      foreign key (root_request_id) references public.whatsmedi_provider_requests(id);
  end if;
  if not exists (
    select 1 from pg_constraint where conname='whatsmedi_provider_requests_previous_request_fk'
  ) then
    alter table public.whatsmedi_provider_requests
      add constraint whatsmedi_provider_requests_previous_request_fk
      foreign key (previous_request_id) references public.whatsmedi_provider_requests(id);
  end if;
  if not exists (
    select 1 from pg_constraint where conname='whatsmedi_provider_requests_rematch_sequence_check'
  ) then
    alter table public.whatsmedi_provider_requests
      add constraint whatsmedi_provider_requests_rematch_sequence_check
      check (rematch_sequence >= 0);
  end if;
end $$;

create unique index if not exists whatsmedi_provider_requests_one_replacement_per_predecessor
  on public.whatsmedi_provider_requests(previous_request_id)
  where previous_request_id is not null;

create index if not exists whatsmedi_provider_requests_root_request_idx
  on public.whatsmedi_provider_requests(root_request_id, rematch_sequence);

create index if not exists whatsmedi_provider_requests_eligibility_decision_idx
  on public.whatsmedi_provider_requests ((eligibility_provenance->>'decision'));

create or replace function public.whatsmedi_marketplace_match(
  p_account uuid,
  p_actor uuid,
  p_person uuid,
  p_subject_actor uuid,
  p_input jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  row record;
  authority jsonb;
  mid uuid;
  results jsonb := '[]';
  expires timestamptz;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  perform public.whatsmedi_require_operator(p_account,p_actor);
  perform public.whatsmedi_require_consent(p_account,p_person,p_actor,'care_coordination');
  perform public.whatsmedi_supply_consent(p_account,p_person,p_subject_actor);

  for row in
    select a.*, s.account_id provider_account_id, s.active service_active, s.capability_code,
           s.delivery_mode, s.location_code,
           p.active provider_active,
           o.id offering_id,o.version offering_version,o.terms,o.price_minor,o.currency
    from public.whatsmedi_supply_slots a
    join public.whatsmedi_services s on s.id=a.service_id and s.account_id=a.account_id
    join public.whatsmedi_providers p on p.id=s.provider_id and p.account_id=s.account_id
    join public.whatsmedi_marketplace_offerings o
      on o.service_id=s.id and o.account_id=s.account_id and o.active
    where s.capability_code=p_input->>'capability'
      and s.location_code=p_input->>'location'
      and s.delivery_mode=p_input->>'deliveryMode'
      and p.active
      and s.active
      and a.state='open'
      and a.starts_at>now()
      and a.starts_at>=(p_input->>'from')::timestamptz
      and a.ends_at<=(p_input->>'to')::timestamptz
      and (
        select count(*)
        from public.whatsmedi_provider_requests r
        where r.provider_account_id=a.account_id
          and r.slot_id=a.id
          and (
            r.state in ('accepted','completed')
            or (r.state='reserved' and r.reservation_expires_at>now())
          )
      ) < a.capacity
    order by a.starts_at,a.id
    limit 20
  loop
    begin
      authority:=public.whatsmedi_supply_authority(row.service_id);
    exception when insufficient_privilege then
      continue;
    end;

    expires:=least(
      now()+interval '5 minutes',
      row.starts_at,
      (authority->>'verificationExpiresAt')::timestamptz
    );

    authority:=authority||jsonb_build_object(
      'matchId',null,
      'slotId',row.id,
      'slotVersion',row.version,
      'startsAt',row.starts_at,
      'endsAt',row.ends_at,
      'timezone',row.timezone,
      'offeringId',row.offering_id,
      'offeringVersion',row.offering_version,
      'terms',row.terms,
      'priceMinor',row.price_minor,
      'currency',row.currency,
      'eligibility','appointment_request_only',
      'clinicalEligibilityEstablished',false,
      'providerActive',row.provider_active,
      'serviceActive',row.service_active,
      'capability',row.capability_code,
      'supportedChannel',row.delivery_mode,
      'serviceability',jsonb_build_object(
        'location',row.location_code,'matched',true,'source','service.location_code'
      ),
      'availability',jsonb_build_object(
        'state','AVAILABLE','capacity',row.capacity,'slotId',row.id
      ),
      'sourceUpdatedAt',null,
      'verificationExpiresAt',authority->>'verificationExpiresAt',
      'canonicalEligibility',jsonb_build_object(
        'decision','ELIGIBLE',
        'reason','persisted_provider_service_slot_authority',
        'evaluatedAt',now(),
        'engine','marketplace_db_v1'
      )
    );

    insert into public.whatsmedi_marketplace_matches(
      account_id,provider_account_id,person_id,offering_id,slot_id,slot_version,
      offering_version,provenance,expires_at,correlation_id
    )
    values(
      p_account,row.provider_account_id,p_person,row.offering_id,row.id,row.version,
      row.offering_version,authority,expires,
      coalesce(p_input->>'correlationId',gen_random_uuid()::text)
    )
    returning id into mid;

    results:=results||jsonb_build_array(
      authority||jsonb_build_object('matchId',mid,'expiresAt',expires)
    );
  end loop;
  return results;
end;
$$;

revoke execute on function public.whatsmedi_marketplace_match(uuid,uuid,uuid,uuid,jsonb)
from public, anon, authenticated;
grant execute on function public.whatsmedi_marketplace_match(uuid,uuid,uuid,uuid,jsonb)
to service_role;

create or replace function public.create_whatsmedi_gate5_appointment(p_execution_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  e public.whatsmedi_action_executions;
  ctx jsonb;
  a public.whatsmedi_supply_slots;
  answer jsonb;
  mid uuid;
  v_root uuid;
  v_previous uuid;
  v_sequence integer;
  v_recovery jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  select * into strict e
  from public.whatsmedi_action_executions
  where id=p_execution_id
  for update;

  if e.status<>'executing'
     or e.request->'input'->>'workflow' is distinct from 'gate5' then
    raise exception 'Governed Gate 5 claim required' using errcode='42501';
  end if;

  mid:=(e.request->'input'->>'matchId')::uuid;
  ctx:=public.whatsmedi_gate5_context(e.account_id,e.person_id,mid);

  if ctx->'canonicalEligibility'->>'decision' is distinct from 'ELIGIBLE' then
    raise exception 'Canonical eligibility required' using errcode='42501';
  end if;

  select * into strict a
  from public.whatsmedi_supply_slots
  where id=(ctx->>'slotId')::uuid
  for update;

  ctx:=public.whatsmedi_gate5_context(e.account_id,e.person_id,mid);

  if ctx->>'providerId' is distinct from e.request->'input'->>'providerId'
     or ctx->>'serviceId' is distinct from e.request->'input'->>'serviceId'
     or (ctx->>'startsAt')::timestamptz is distinct from
        (e.request->'input'->>'scheduledAt')::timestamptz then
    raise exception 'Match substitution denied' using errcode='42501';
  end if;

  if exists(select 1 from public.whatsmedi_provider_requests where id=e.id) then
    return jsonb_build_object(
      'appointmentId',e.id,'providerId',ctx->>'providerId',
      'personId',e.person_id,'status','pending'
    );
  end if;

  if (
    select count(*)
    from public.whatsmedi_provider_requests
    where slot_id=a.id
      and (
        state in ('accepted','completed')
        or (state='reserved' and reservation_expires_at>now())
      )
  ) >= a.capacity then
    raise exception 'Capacity unavailable' using errcode='23505';
  end if;

  v_root:=nullif(e.request->'input'->>'rootRequestId','')::uuid;
  v_previous:=nullif(e.request->'input'->>'previousRequestId','')::uuid;
  v_sequence:=coalesce(nullif(e.request->'input'->>'rematchSequence','')::integer,0);
  v_recovery:=e.request->'input'->'recoveryProvenance';

  answer:=public.create_whatsmedi_action_appointment(e.id);

  insert into public.whatsmedi_health_events(
    account_id,person_id,event_type,title,metadata,source,
    source_reference,verification_status,occurred_at,recorded_by
  )
  values(
    e.account_id,e.person_id,'provider_request_submitted',
    'Governed provider request submitted',
    jsonb_build_object(
      'gate','5','executionId',e.id,'providerState','requested',
      'correlationId',e.correlation_id,'previousRequestId',v_previous,
      'rootRequestId',v_root,'rematchSequence',v_sequence
    ),
    'system_recorded',e.id::text,'verified',now(),e.actor_id
  );

  insert into public.whatsmedi_provider_requests(
    id,appointment_id,match_id,slot_id,provider_id,account_id,person_id,state,
    reservation_expires_at,correlation_id,eligibility_provenance,
    recovery_provenance,root_request_id,previous_request_id,rematch_sequence
  )
  values(
    e.id,e.id,mid,a.id,(ctx->>'providerId')::uuid,e.account_id,e.person_id,'reserved',
    least(now()+interval '15 minutes',a.starts_at),e.correlation_id,
    jsonb_build_object(
      'decision','ELIGIBLE',
      'reason',ctx->'canonicalEligibility'->>'reason',
      'evaluatedAt',ctx->'canonicalEligibility'->>'evaluatedAt',
      'engine',ctx->'canonicalEligibility'->>'engine',
      'matchId',mid,
      'providerId',ctx->>'providerId',
      'serviceId',ctx->>'serviceId',
      'slotId',ctx->>'slotId',
      'capability',ctx->>'capability',
      'supportedChannel',ctx->>'supportedChannel',
      'serviceability',ctx->'serviceability',
      'availability',ctx->'availability',
      'verificationExpiresAt',ctx->>'verificationExpiresAt'
    ),
    v_recovery,v_root,v_previous,v_sequence
  );

  update public.whatsmedi_appointments
  set metadata=metadata||jsonb_build_object(
    'gate','5','bookingState','reserved','matchId',mid,
    'serviceId',ctx->>'serviceId','previousRequestId',v_previous,
    'rootRequestId',v_root,'rematchSequence',v_sequence
  )
  where id=e.id;

  return answer;
end;
$$;

revoke execute on function public.create_whatsmedi_gate5_appointment(uuid)
from public, anon, authenticated;
grant execute on function public.create_whatsmedi_gate5_appointment(uuid)
to service_role;

create or replace function public.whatsmedi_provider_decide(
  p_account uuid,
  p_actor uuid,
  p_request uuid,
  p_key text,
  p_version integer,
  p_state text,
  p_evidence text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  r public.whatsmedi_provider_requests;
  prior public.whatsmedi_operational_commands;
  payload jsonb;
  result jsonb;
  event_id uuid;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  select * into strict r
  from public.whatsmedi_provider_requests
  where id=p_request;

  if r.provider_account_id is distinct from p_account then
    raise exception 'Request outside account' using errcode='42501';
  end if;

  perform public.whatsmedi_supply_owner(p_account,p_actor,r.provider_id);
  perform public.whatsmedi_supply_consent(r.account_id,r.person_id);

  if nullif(trim(p_key),'') is null then
    raise exception 'Command key required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_account::text||p_key,0));

  payload:=jsonb_build_object(
    'requestId',p_request,'version',p_version,'state',p_state,'evidence',p_evidence
  );

  select * into prior
  from public.whatsmedi_operational_commands
  where account_id=p_account and command_key=p_key;

  if prior.command_key is not null then
    if prior.actor_id<>p_actor
       or prior.operation<>'provider.decide'
       or prior.payload<>payload then
      raise exception 'Command conflict' using errcode='23505';
    end if;
    return prior.result;
  end if;

  perform 1
  from public.whatsmedi_supply_slots
  where id=r.slot_id and account_id=p_account
  for update;

  select * into strict r
  from public.whatsmedi_provider_requests
  where id=p_request and provider_account_id=p_account
  for update;

  if r.version is distinct from p_version then
    raise exception 'Stale request' using errcode='23505';
  end if;

  if not (
    (r.state='reserved' and p_state in ('accepted','rejected','cancelled','failed'))
    or (r.state='accepted' and p_state in ('completed','cancelled','failed'))
  ) then
    raise exception 'Invalid provider transition' using errcode='22023';
  end if;

  if not exists(
    select 1
    from public.whatsmedi_action_executions execution
    where execution.id=r.id
      and execution.status='completed'
      and execution.result->>'status'='completed'
  ) then
    raise exception 'Finalized governed request required' using errcode='42501';
  end if;

  if p_state='accepted' then
    perform public.whatsmedi_supply_authority(
      (select service_id from public.whatsmedi_supply_slots
       where id=r.slot_id and account_id=p_account)
    );
    if r.reservation_expires_at<=now() then
      raise exception 'Reservation expired' using errcode='23505';
    end if;
  end if;

  if nullif(trim(p_evidence),'') is null then
    raise exception 'Attributable provider evidence required' using errcode='22023';
  end if;

  update public.whatsmedi_provider_requests
  set state=p_state,version=version+1,updated_at=now()
  where id=r.id and provider_account_id=p_account;

  update public.whatsmedi_appointments
  set status=case p_state
      when 'accepted' then 'confirmed'
      when 'completed' then 'completed'
      else 'cancelled'
    end,
    metadata=metadata||jsonb_build_object(
      'bookingState',p_state,'providerStatus',p_state,
      'providerActor',p_actor,'providerEvidence',p_evidence
    ),
    updated_at=now()
  where id=r.appointment_id and account_id=r.account_id;

  insert into public.whatsmedi_health_events(
    account_id,person_id,event_type,title,metadata,source,
    source_reference,verification_status,occurred_at,recorded_by
  )
  values(
    r.account_id,r.person_id,'provider_operational_state',
    'Provider request '||p_state,
    jsonb_build_object(
      'gate','5','requestId',r.id,'executionId',r.id,
      'providerId',r.provider_id,'providerActor',p_actor,
      'providerState',p_state,'version',r.version+1,
      'correlationId',r.correlation_id,'evidenceReference',p_evidence,
      'fulfilmentIndependentlyVerified',false
    ),
    'provider_entered',r.id::text,'verified',now(),p_actor
  )
  returning id into event_id;

  if p_state in ('rejected','failed') then
    update public.whatsmedi_provider_requests
    set recovery_provenance=jsonb_build_object(
      'status','RECOVERY_NEEDED',
      'trigger','provider_'||p_state,
      'reason',p_evidence,
      'eventId',event_id,
      'providerId',r.provider_id,
      'providerAccountId',r.provider_account_id,
      'actorId',p_actor,
      'occurredAt',now()
    )
    where id=r.id;

    insert into public.whatsmedi_health_events(
      account_id,person_id,event_type,title,metadata,source,
      source_reference,verification_status,occurred_at,recorded_by
    )
    values(
      r.account_id,r.person_id,'provider_recovery_required',
      'Provider recovery required',
      jsonb_build_object(
        'requestId',r.id,'providerId',r.provider_id,
        'trigger','provider_'||p_state,'correlationId',r.correlation_id,
        'providerEventId',event_id
      ),
      'system_recorded',r.id::text,'verified',now(),p_actor
    );
  end if;

  result:=jsonb_build_object(
    'requestId',r.id,'state',p_state,'version',r.version+1,
    'eventId',event_id,'actorId',p_actor,'correlationId',r.correlation_id,
    'recoveryRequired',p_state in ('rejected','failed')
  );

  insert into public.whatsmedi_operational_commands(
    account_id,command_key,actor_id,operation,payload,result
  )
  values(p_account,p_key,p_actor,'provider.decide',payload,result);

  return result;
end;
$$;

revoke execute on function public.whatsmedi_provider_decide(uuid,uuid,uuid,text,integer,text,text)
from public, anon, authenticated;
grant execute on function public.whatsmedi_provider_decide(uuid,uuid,uuid,text,integer,text,text)
to service_role;

create or replace function public.whatsmedi_provider_rematch(
  p_account uuid,
  p_actor uuid,
  p_original_request uuid,
  p_replacement_match uuid,
  p_key text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  original public.whatsmedi_provider_requests;
  prior public.whatsmedi_operational_commands;
  original_execution public.whatsmedi_action_executions;
  replacement_match public.whatsmedi_marketplace_matches;
  ctx jsonb;
  old_service public.whatsmedi_services;
  consent_row public.whatsmedi_person_authorizations;
  new_execution_id uuid;
  new_sequence integer;
  root_id uuid;
  recovery jsonb;
  appointment_result jsonb;
  finish_result jsonb;
  result jsonb;
  recovery_event uuid;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  if nullif(trim(p_key),'') is null then
    raise exception 'Command key required' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('provider-rematch:'||p_original_request::text,0)
  );

  select * into strict original
  from public.whatsmedi_provider_requests
  where id=p_original_request
  for update;

  if original.account_id is distinct from p_account then
    raise exception 'Request outside seeker account' using errcode='42501';
  end if;

  if original.state not in ('rejected','failed') then
    raise exception 'Recovery-eligible failed request required' using errcode='22023';
  end if;

  if original.recovery_provenance is null
     or original.recovery_provenance->>'status' is distinct from 'RECOVERY_NEEDED' then
    raise exception 'Durable recovery event required' using errcode='42501';
  end if;

  select * into strict original_execution
  from public.whatsmedi_action_executions
  where id=original.id
  for share;

  if original_execution.actor_id is distinct from p_actor then
    raise exception 'Original seeker actor required' using errcode='42501';
  end if;

  perform public.whatsmedi_supply_consent(
    original.account_id, original.person_id, original.person_id
  );

  select * into prior
  from public.whatsmedi_operational_commands
  where account_id=p_account and command_key=p_key;

  if prior.command_key is not null then
    if prior.actor_id<>p_actor or prior.operation<>'provider.rematch'
       or prior.payload<>jsonb_build_object(
         'originalRequestId',p_original_request,'replacementMatchId',p_replacement_match
       ) then
      raise exception 'Command conflict' using errcode='23505';
    end if;
    return prior.result;
  end if;

  if exists(
    select 1 from public.whatsmedi_provider_requests
    where previous_request_id=original.id
  ) then
    select jsonb_build_object(
      'status','completed',
      'originalRequestId',original.id,
      'replacementRequestId',r.id,
      'replacementProviderId',r.provider_id,
      'correlationId',r.correlation_id,
      'replayed',true
    )
    into result
    from public.whatsmedi_provider_requests r
    where r.previous_request_id=original.id
    limit 1;

    insert into public.whatsmedi_operational_commands(
      account_id,command_key,actor_id,operation,payload,result
    )
    values(
      p_account,p_key,p_actor,'provider.rematch',
      jsonb_build_object(
        'originalRequestId',p_original_request,'replacementMatchId',p_replacement_match
      ),
      result
    );
    return result;
  end if;

  select * into strict replacement_match
  from public.whatsmedi_marketplace_matches
  where id=p_replacement_match
    and account_id=original.account_id
    and person_id=original.person_id
  for share;

  if replacement_match.expires_at<=now() then
    raise exception 'Current replacement match required' using errcode='23505';
  end if;

  if replacement_match.provenance->'canonicalEligibility'->>'decision'
     is distinct from 'ELIGIBLE' then
    raise exception 'Eligible replacement match required' using errcode='42501';
  end if;

  ctx:=public.whatsmedi_gate5_context(
    original.account_id,original.person_id,p_replacement_match
  );

  if (ctx->>'providerId')::uuid=original.provider_id then
    raise exception 'Replacement provider must differ' using errcode='22023';
  end if;

  select s.* into strict old_service
  from public.whatsmedi_services s
  join public.whatsmedi_supply_slots sl
    on sl.service_id=s.id
  where sl.id=original.slot_id;

  if ctx->>'capability' is distinct from old_service.capability_code then
    raise exception 'Replacement capability mismatch' using errcode='22023';
  end if;

  select * into strict consent_row
  from public.whatsmedi_person_authorizations
  where account_id=original.account_id
    and person_id=original.person_id
    and actor_type='patient'
    and actor_id=original.person_id::text
    and relationship='self'
    and purpose='appointment_booking'
    and status='active'
    and granted_at<=now()
    and (expires_at is null or expires_at>now())
  for share;

  new_execution_id:=gen_random_uuid();
  root_id:=coalesce(original.root_request_id,original.id);
  new_sequence:=original.rematch_sequence+1;
  recovery:=original.recovery_provenance||jsonb_build_object(
    'originalRequestId',original.id,
    'previousProviderId',original.provider_id,
    'replacementMatchId',p_replacement_match,
    'replacementProviderId',ctx->>'providerId',
    'rematchSequence',new_sequence,
    'rematchStartedAt',now()
  );

  insert into public.whatsmedi_action_executions(
    id,account_id,person_id,contact_id,actor_id,correlation_id,
    idempotency_key,fingerprint,request,consent,status
  )
  values(
    new_execution_id,original.account_id,original.person_id,
    original_execution.contact_id,p_actor,original.correlation_id,
    'rematch:'||p_key,
    'rematch:'||original.id::text||':'||p_replacement_match::text,
    jsonb_build_object(
      'actionId','appointment.create',
      'accountId',original.account_id,
      'personId',original.person_id,
      'actorId',p_actor,
      'contactId',original_execution.contact_id,
      'correlationId',original.correlation_id,
      'idempotencyKey','rematch:'||p_key,
      'userConfirmed',true,
      'input',jsonb_build_object(
        'workflow','gate5',
        'matchId',p_replacement_match,
        'providerId',ctx->>'providerId',
        'serviceId',ctx->>'serviceId',
        'scheduledAt',ctx->>'startsAt',
        'appointmentType',coalesce(ctx->>'serviceName','provider_rematch'),
        'rootRequestId',root_id,
        'previousRequestId',original.id,
        'rematchSequence',new_sequence,
        'recoveryProvenance',recovery
      )
    ),
    to_jsonb(consent_row),
    'executing'
  );

  appointment_result:=public.create_whatsmedi_gate5_appointment(new_execution_id);

  finish_result:=public.finish_whatsmedi_gate5_action(
    new_execution_id,
    jsonb_build_object(
      'actionId','appointment.create',
      'status','completed',
      'message','Replacement provider request submitted and awaiting provider response.',
      'correlationId',original.correlation_id,
      'idempotencyKey','rematch:'||p_key,
      'audit',jsonb_build_object(
        'accountId',original.account_id,
        'personId',original.person_id,
        'actorId',p_actor,
        'rematch',true,
        'previousRequestId',original.id
      ),
      'data',appointment_result
    ),
    jsonb_build_array(
      jsonb_build_object(
        'stage','provider_rematch',
        'originalRequestId',original.id,
        'replacementRequestId',new_execution_id,
        'at',now()
      )
    )
  );

  insert into public.whatsmedi_health_events(
    account_id,person_id,event_type,title,metadata,source,
    source_reference,verification_status,occurred_at,recorded_by
  )
  values(
    original.account_id,original.person_id,'provider_rematched',
    'Provider replacement assigned',
    jsonb_build_object(
      'originalRequestId',original.id,
      'replacementRequestId',new_execution_id,
      'previousProviderId',original.provider_id,
      'replacementProviderId',ctx->>'providerId',
      'replacementMatchId',p_replacement_match,
      'rematchSequence',new_sequence,
      'correlationId',original.correlation_id
    ),
    'system_recorded',new_execution_id::text,'verified',now(),p_actor
  )
  returning id into recovery_event;

  update public.whatsmedi_provider_requests
  set recovery_provenance=recovery_provenance||jsonb_build_object(
    'status','REMATCHED',
    'replacementRequestId',new_execution_id,
    'replacementProviderId',ctx->>'providerId',
    'rematchEventId',recovery_event,
    'rematchedAt',now()
  )
  where id=original.id;

  update public.whatsmedi_provider_requests
  set recovery_provenance=coalesce(recovery_provenance,'{}'::jsonb)||jsonb_build_object(
    'status','REPLACEMENT_ASSIGNED',
    'originalRequestId',original.id,
    'rematchEventId',recovery_event
  )
  where id=new_execution_id;

  result:=jsonb_build_object(
    'status','completed',
    'originalRequestId',original.id,
    'replacementRequestId',new_execution_id,
    'replacementProviderId',ctx->>'providerId',
    'replacementMatchId',p_replacement_match,
    'rematchSequence',new_sequence,
    'correlationId',original.correlation_id,
    'actionResult',finish_result,
    'replayed',false
  );

  insert into public.whatsmedi_operational_commands(
    account_id,command_key,actor_id,operation,payload,result
  )
  values(
    p_account,p_key,p_actor,'provider.rematch',
    jsonb_build_object(
      'originalRequestId',p_original_request,
      'replacementMatchId',p_replacement_match
    ),
    result
  );

  return result;
end;
$$;

revoke execute on function public.whatsmedi_provider_rematch(uuid,uuid,uuid,uuid,text)
from public, anon, authenticated;
grant execute on function public.whatsmedi_provider_rematch(uuid,uuid,uuid,uuid,text)
to service_role;

create or replace function public.whatsmedi_provider_inbox(
  p_account uuid,
  p_actor uuid,
  p_provider uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare result jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  perform public.whatsmedi_supply_owner(p_account,p_actor,p_provider);

  select coalesce(jsonb_agg(jsonb_build_object(
    'requestId',r.id,
    'state',r.state,
    'version',r.version,
    'reservationExpiresAt',r.reservation_expires_at,
    'reservationExpired',r.state='reserved' and r.reservation_expires_at<=now(),
    'correlationId',r.correlation_id,
    'serviceId',a.service_id,
    'startsAt',a.starts_at,
    'endsAt',a.ends_at,
    'timezone',a.timezone,
    'eligibilityProvenance',coalesce(
      r.eligibility_provenance,
      jsonb_build_object('decision','UNKNOWN_HISTORICAL')
    ),
    'recoveryProvenance',r.recovery_provenance,
    'rootRequestId',r.root_request_id,
    'previousRequestId',r.previous_request_id,
    'rematchSequence',r.rematch_sequence,
    'isCurrentAssignment',not exists(
      select 1 from public.whatsmedi_provider_requests child
      where child.previous_request_id=r.id
    ),
    'actionable',
      r.state in ('reserved','accepted')
      and not exists(
        select 1 from public.whatsmedi_provider_requests child
        where child.previous_request_id=r.id
      ),
    'clarification',clarification.value
  ) order by r.created_at),'[]') into result
  from public.whatsmedi_provider_requests r
  join public.whatsmedi_supply_slots a
    on a.id=r.slot_id and a.account_id=r.provider_account_id
  left join lateral (
    select jsonb_build_object(
      'interactionId',requested.id,
      'question',requested.question,
      'status',requested.state,
      'reply',reply.reply,
      'replyId',reply.id,
      'version',requested.request_version
    ) as value
    from public.whatsmedi_provider_request_interactions requested
    left join lateral (
      select response.id,response.reply
      from public.whatsmedi_provider_request_interactions response
      where response.account_id=r.account_id
        and response.request_id=r.id
        and response.person_id=r.person_id
        and response.provider_id=r.provider_id
        and response.interaction_type='clarification_reply'
        and response.parent_interaction_id=requested.id
      order by response.created_at desc,response.id desc
      limit 1
    ) reply on true
    where requested.account_id=r.account_id
      and requested.person_id=r.person_id
      and requested.provider_id=r.provider_id
      and requested.request_id=r.id
      and requested.interaction_type='clarification'
    order by requested.created_at desc,requested.id desc
    limit 1
  ) clarification on true
  where r.provider_account_id=p_account
    and r.provider_id=p_provider
    and exists(
      select 1 from public.whatsmedi_action_executions e
      where e.id=r.id and e.status='completed' and e.result->>'status'='completed'
    )
    and exists(
      select 1 from public.whatsmedi_person_accounts pa
      where pa.account_id=r.account_id
        and pa.person_id=r.person_id
        and pa.status='active'
    )
    and exists(
      select 1 from public.whatsmedi_person_authorizations c
      where c.account_id=r.account_id
        and c.person_id=r.person_id
        and c.actor_type='patient'
        and c.actor_id=r.person_id::text
        and c.relationship='self'
        and c.purpose='appointment_booking'
        and c.status='active'
        and c.granted_at<=now()
        and (c.expires_at is null or c.expires_at>now())
    );

  return result;
end;
$$;

revoke execute on function public.whatsmedi_provider_inbox(uuid,uuid,uuid)
from public, anon, authenticated;
grant execute on function public.whatsmedi_provider_inbox(uuid,uuid,uuid)
to service_role;

