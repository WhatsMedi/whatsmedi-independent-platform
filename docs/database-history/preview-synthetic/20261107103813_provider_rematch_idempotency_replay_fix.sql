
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
  command_payload jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  if nullif(trim(p_key),'') is null then
    raise exception 'Command key required' using errcode='22023';
  end if;

  command_payload:=jsonb_build_object(
    'originalRequestId',p_original_request,
    'replacementMatchId',p_replacement_match
  );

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

  select * into strict original_execution
  from public.whatsmedi_action_executions
  where id=original.id
  for share;

  if original_execution.actor_id is distinct from p_actor then
    raise exception 'Original seeker actor required' using errcode='42501';
  end if;

  select * into prior
  from public.whatsmedi_operational_commands
  where account_id=p_account and command_key=p_key;

  if prior.command_key is not null then
    if prior.actor_id<>p_actor
       or prior.operation<>'provider.rematch'
       or prior.payload<>command_payload then
      raise exception 'Command conflict' using errcode='23505';
    end if;
    return prior.result||jsonb_build_object('replayed',true);
  end if;

  if original.state not in ('rejected','failed') then
    raise exception 'Recovery-eligible failed request required' using errcode='22023';
  end if;

  if original.recovery_provenance is null
     or original.recovery_provenance->>'status' not in ('RECOVERY_NEEDED','REMATCHED') then
    raise exception 'Durable recovery event required' using errcode='42501';
  end if;

  if exists(
    select 1
    from public.whatsmedi_provider_requests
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
    values(p_account,p_key,p_actor,'provider.rematch',command_payload,result);
    return result;
  end if;

  perform public.whatsmedi_supply_consent(
    original.account_id,original.person_id,original.person_id
  );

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
  join public.whatsmedi_supply_slots sl on sl.service_id=s.id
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
  values(p_account,p_key,p_actor,'provider.rematch',command_payload,result);

  return result;
end;
$$;

revoke execute on function public.whatsmedi_provider_rematch(uuid,uuid,uuid,uuid,text)
from public, anon, authenticated;
grant execute on function public.whatsmedi_provider_rematch(uuid,uuid,uuid,uuid,text)
to service_role;

