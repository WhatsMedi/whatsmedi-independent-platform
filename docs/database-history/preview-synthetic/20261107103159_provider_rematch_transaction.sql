begin;

create table if not exists public.whatsmedi_provider_rematch_commands (
  account_id uuid not null references public.accounts(id),
  root_request_id uuid not null references public.whatsmedi_provider_requests(id),
  recovery_event_id uuid not null references public.whatsmedi_health_events(id),
  command_key text not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (account_id, root_request_id, recovery_event_id),
  unique (account_id, command_key)
);
alter table public.whatsmedi_provider_rematch_commands enable row level security;
revoke all on public.whatsmedi_provider_rematch_commands from public, anon, authenticated, service_role;

create or replace function public.whatsmedi_provider_rematch(
  p_account uuid,
  p_actor uuid,
  p_request uuid,
  p_expected_version integer,
  p_recovery_event uuid,
  p_provider_id uuid,
  p_service_id uuid,
  p_match_input jsonb,
  p_command_key text
) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  a public.whatsmedi_provider_requests;
  prior public.whatsmedi_provider_rematch_commands;
  event_row public.whatsmedi_health_events;
  slot public.whatsmedi_supply_slots;
  service public.whatsmedi_services;
  authority jsonb;
  provenance jsonb;
  match_id uuid;
  execution_result jsonb;
  claim_request jsonb;
  execution_id uuid;
  appointment_result jsonb;
  result jsonb;
  v_starts_at timestamptz;
  v_ends_at timestamptz;
  correlation text;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode = '42501';
  end if;
  if nullif(trim(p_command_key), '') is null then
    raise exception 'Rematch command key required' using errcode = '22023';
  end if;
  perform public.whatsmedi_require_operator(p_account, p_actor);
  perform pg_advisory_xact_lock(hashtextextended('provider-rematch:' || p_account::text || ':' || p_request::text, 0));

  select * into prior from public.whatsmedi_provider_rematch_commands
   where account_id=p_account and root_request_id=p_request and recovery_event_id=p_recovery_event
   for update;
  if prior.command_key is not null then
    if prior.command_key <> p_command_key then
      raise exception 'Rematch command conflict' using errcode='23505';
    end if;
    return prior.result || jsonb_build_object('replayed', true);
  end if;

  select * into a from public.whatsmedi_provider_requests where id=p_request and account_id=p_account for update;
  if a.id is null then raise exception 'REMATCH_NOT_ALLOWED' using errcode='42501'; end if;
  if a.version is distinct from p_expected_version then raise exception 'STALE_ASSIGNMENT' using errcode='23505'; end if;
  if a.state not in ('rejected','failed') then raise exception 'REMATCH_NOT_ALLOWED' using errcode='42501'; end if;
  if a.recovery_provenance->>'replacementRequestId' is not null then raise exception 'RECOVERY_ALREADY_COMPLETED' using errcode='23505'; end if;

  select * into event_row from public.whatsmedi_health_events
   where id=p_recovery_event and account_id=p_account and person_id=a.person_id
     and event_type='provider_operational_state' and source_reference=a.id::text
     and metadata->>'providerState' in ('rejected','failed') for share;
  if event_row.id is null then raise exception 'REMATCH_RECOVERY_EVENT_REQUIRED' using errcode='42501'; end if;

  correlation := a.correlation_id;
  if p_provider_id is null or p_service_id is null then
    result := jsonb_build_object('state','RECOVERY_NEEDED','requestId',a.id,'recoveryEventId',event_row.id,'correlationId',correlation,'replayed',false);
    update public.whatsmedi_provider_requests set recovery_provenance=coalesce(recovery_provenance,'{}'::jsonb)||jsonb_build_object('recoveryEventId',event_row.id,'recoveryState','RECOVERY_NEEDED','evaluatedAt',now(),'initiatingActor',p_actor,'correlationId',correlation) where id=a.id;
    insert into public.whatsmedi_provider_rematch_commands(account_id,root_request_id,recovery_event_id,command_key,result) values(p_account,a.id,event_row.id,p_command_key,result);
    return result;
  end if;

  select * into service from public.whatsmedi_services where id=p_service_id and provider_id=p_provider_id and account_id=p_account and active for share;
  if service.id is null then raise exception 'NO_ELIGIBLE_REPLACEMENT' using errcode='42501'; end if;
  v_starts_at := (p_match_input->>'startsAt')::timestamptz;
  v_ends_at := (p_match_input->>'endsAt')::timestamptz;
  select * into slot from public.whatsmedi_supply_slots sl where sl.service_id=service.id and sl.state='open' and sl.starts_at=v_starts_at and sl.ends_at=v_ends_at for share;
  if slot.id is null or slot.starts_at<=now() then raise exception 'NO_ELIGIBLE_REPLACEMENT' using errcode='42501'; end if;
  authority := public.whatsmedi_supply_authority(service.id);
  if authority->>'providerId' is distinct from p_provider_id::text then raise exception 'NO_ELIGIBLE_REPLACEMENT' using errcode='42501'; end if;
  if authority->>'capability' is distinct from p_match_input->>'capability' or authority->>'deliveryMode' is distinct from p_match_input->>'deliveryMode' or authority->>'location' is distinct from p_match_input->>'location' then raise exception 'NO_ELIGIBLE_REPLACEMENT' using errcode='42501'; end if;
  if (select count(*) from public.whatsmedi_provider_requests where slot_id=slot.id and (state in ('accepted','completed') or (state='reserved' and reservation_expires_at>now()))) >= slot.capacity then raise exception 'NO_ELIGIBLE_REPLACEMENT' using errcode='42501'; end if;

  provenance := authority || jsonb_build_object('decision','eligible','reason','all_persisted_inputs_valid','evaluatedAt',now(),'providerId',p_provider_id,'serviceId',service.id,'slotId',slot.id,'slotVersion',slot.version,'startsAt',slot.starts_at,'endsAt',slot.ends_at,'timezone',slot.timezone,'rootRequestId',a.id,'previousProviderRequestId',a.id,'recoveryEventId',event_row.id,'correlationId',correlation,'rematchSequence',1);
  insert into public.whatsmedi_marketplace_matches(account_id,provider_account_id,person_id,offering_id,slot_id,slot_version,offering_version,provenance,expires_at,correlation_id)
    select p_account,p_provider_id,a.person_id,o.id,slot.id,slot.version,o.version,provenance,least(now()+interval '5 minutes',slot.starts_at,(authority->>'verificationExpiresAt')::timestamptz),correlation
    from public.whatsmedi_marketplace_offerings o where o.service_id=service.id and o.active returning id into match_id;
  if match_id is null then raise exception 'NO_ELIGIBLE_REPLACEMENT' using errcode='42501'; end if;

  claim_request := jsonb_build_object(
    'actionId','appointment.create','actorId',a.person_id,'personId',a.person_id,
    'accountId',p_account,
    'contactId',(select contact_id from public.whatsmedi_action_executions where id=a.id),
    'correlationId',correlation,'idempotencyKey',p_command_key || ':execution',
    'userConfirmed',true,
    'input',jsonb_build_object('workflow','gate5','providerId',p_provider_id,
      'serviceId',service.id,'scheduledAt',slot.starts_at,
      'appointmentType',service.name,'matchId',match_id)
  );
  execution_result := public.claim_whatsmedi_action(claim_request,encode(extensions.digest(p_command_key || ':rematch','sha256'),'hex'));
  execution_id := (execution_result->>'id')::uuid;
  appointment_result := public.create_whatsmedi_gate5_appointment(execution_id);
  perform public.finish_whatsmedi_gate5_action(execution_id,jsonb_build_object('actionId','appointment.create','status','completed','message','Provider rematch created','correlationId',correlation,'idempotencyKey',p_command_key || ':execution','data',appointment_result),jsonb_build_array(jsonb_build_object('stage','provider_rematch','at',now())));
  update public.whatsmedi_provider_requests set eligibility_provenance=provenance,recovery_provenance=jsonb_build_object('recoveryEventId',event_row.id,'previousProviderId',a.provider_id,'previousProviderRequestId',a.id,'replacementProviderId',p_provider_id,'replacementRequestId',execution_id,'replacementMatchId',match_id,'rematchSequence',1,'evaluatedAt',now(),'initiatingActor',p_actor,'correlationId',correlation) where id=execution_id;
  insert into public.whatsmedi_domain_outbox(tenant_id,aggregate_type,aggregate_id,event_type,idempotency_key,payload_json,correlation_id,causation_id) values(p_account,'provider_request',execution_id,'provider_rematch_assigned',p_command_key,jsonb_build_object('previousRequestId',a.id,'recoveryEventId',event_row.id,'replacementRequestId',execution_id,'providerId',p_provider_id,'provenance',provenance),correlation,a.id::text);
  result := jsonb_build_object('state','ASSIGNED','requestId',execution_id,'matchId',match_id,'appointmentId',execution_id,'recoveryEventId',event_row.id,'rematchSequence',1,'provenance',provenance,'replayed',false);
  insert into public.whatsmedi_provider_rematch_commands(account_id,root_request_id,recovery_event_id,command_key,result) values(p_account,a.id,event_row.id,p_command_key,result);
  return result;
end $$;

revoke all on public.whatsmedi_provider_rematch_commands from public, anon, authenticated, service_role;
revoke all on function public.whatsmedi_provider_rematch(uuid,uuid,uuid,integer,uuid,uuid,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.whatsmedi_provider_rematch(uuid,uuid,uuid,integer,uuid,uuid,uuid,jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;


