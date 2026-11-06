-- Local-only, forward-only Gate 5 provider-action contract.
--
-- The legacy whatsmedi_provider_decide RPC remains intact for the original
-- accept/reject callers.  This additive contract exposes only the five named
-- actions below, records every transition in the existing immutable Health OS
-- event log, and keeps all execution at the server/service-role boundary.
begin;

-- A clarification is an interaction alongside the existing request, not a
-- new request state and not a clinical record.  Its content is restricted to
-- this server-only table; Health OS audit events carry only the interaction
-- identifier and lifecycle state.
create table if not exists public.whatsmedi_provider_request_interactions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  request_id uuid not null references public.whatsmedi_provider_requests(id),
  person_id uuid not null references public.whatsmedi_persons(id),
  provider_id uuid not null references public.whatsmedi_providers(id),
  parent_interaction_id uuid references public.whatsmedi_provider_request_interactions(id),
  interaction_type text not null check (interaction_type in ('clarification','clarification_reply')),
  state text not null check (state in ('awaiting_seeker_reply','seeker_replied')),
  request_version integer not null check (request_version > 0),
  question text,
  reply text,
  command_key text not null check (length(command_key) between 8 and 200),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, command_key),
  check (
    (interaction_type = 'clarification' and question is not null and reply is null and parent_interaction_id is null)
    or
    (interaction_type = 'clarification_reply' and question is null and reply is not null and parent_interaction_id is not null)
  )
);
create index if not exists whatsmedi_provider_request_interactions_request
  on public.whatsmedi_provider_request_interactions(account_id, request_id, provider_id, created_at desc);
alter table public.whatsmedi_provider_request_interactions enable row level security;
revoke all on table public.whatsmedi_provider_request_interactions from public, anon, authenticated;
grant all on table public.whatsmedi_provider_request_interactions to service_role;

create or replace function public.whatsmedi_provider_request_action(
  p_account uuid,
  p_actor uuid,
  p_request uuid,
  p_key text,
  p_version integer,
  p_action text,
  p_evidence text,
  p_payload jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  r public.whatsmedi_provider_requests;
  prior public.whatsmedi_operational_commands;
  event_id uuid;
  result jsonb;
  payload jsonb;
  next_state text;
  clarification_question text;
  clarification_id uuid;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode = '42501';
  end if;
  if p_action not in ('ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE') then
    raise exception 'Unsupported provider action' using errcode = '22023';
  end if;
  if jsonb_typeof(p_payload) is distinct from 'object' then
    raise exception 'Provider action payload must be an object' using errcode = '22023';
  end if;
  select * into strict r from public.whatsmedi_provider_requests where id = p_request;
  -- Deliberately before provider-ownership lookup: do not turn request UUIDs
  -- from another account into a provider-side existence oracle.
  if r.provider_account_id is distinct from p_account then
    raise exception 'Request outside account' using errcode = '42501';
  end if;
  perform public.whatsmedi_supply_owner(p_account, p_actor, r.provider_id);
  perform public.whatsmedi_supply_consent(r.account_id, r.person_id);
  if nullif(trim(p_key), '') is null then
    raise exception 'Command key required' using errcode = '22023';
  end if;
  if nullif(trim(p_evidence), '') is null or length(trim(p_evidence)) > 2048 then
    raise exception 'Attributable provider evidence required' using errcode = '22023';
  end if;

  if p_action = 'REQUEST_CLARIFICATION' then
    if exists (select 1 from jsonb_object_keys(p_payload) key where key <> 'question') then
      raise exception 'Unsupported clarification payload' using errcode = '22023';
    end if;
    clarification_question := nullif(trim(p_payload->>'question'), '');
    if clarification_question is null or length(clarification_question) > 1000 then
      raise exception 'Clarification question required' using errcode = '22023';
    end if;
  elsif p_action = 'UPDATE_STATUS' then
    if exists (select 1 from jsonb_object_keys(p_payload) key where key <> 'status') then
      raise exception 'Unsupported status payload' using errcode = '22023';
    end if;
    next_state := p_payload->>'status';
    if next_state not in ('cancelled','failed') then
      raise exception 'Approved terminal status required' using errcode = '22023';
    end if;
  elsif p_payload <> '{}'::jsonb then
    raise exception 'This provider action accepts no payload' using errcode = '22023';
  end if;

  payload := jsonb_build_object(
    'requestId', r.id,
    'version', p_version,
    'action', p_action,
    'evidenceReference', trim(p_evidence),
    'payload', p_payload
  );
  perform pg_advisory_xact_lock(hashtextextended(p_account::text || p_key, 0));
  select * into prior
    from public.whatsmedi_operational_commands
   where account_id = p_account and command_key = p_key;
  if prior.command_key is not null then
    if prior.actor_id <> p_actor
       or prior.operation <> 'provider.request_action'
       or prior.payload <> payload then
      raise exception 'Command conflict' using errcode = '23505';
    end if;
    return prior.result;
  end if;

  perform 1 from public.whatsmedi_supply_slots
   where id = r.slot_id and account_id = p_account for update;
  select * into strict r
    from public.whatsmedi_provider_requests
   where id = p_request and provider_account_id = p_account for update;
  if r.version is distinct from p_version then
    raise exception 'Stale request' using errcode = '23505';
  end if;
  if not exists (
    select 1 from public.whatsmedi_action_executions execution
     where execution.id = r.id
       and execution.status = 'completed'
       and execution.result->>'status' = 'completed'
  ) then
    raise exception 'Finalized governed request required' using errcode = '42501';
  end if;
  if p_action = 'REQUEST_CLARIFICATION' and exists (
    select 1
      from public.whatsmedi_provider_request_interactions interaction
     where interaction.account_id = r.account_id
       and interaction.request_id = r.id
       and interaction.provider_id = r.provider_id
       and interaction.interaction_type = 'clarification'
       and interaction.state = 'awaiting_seeker_reply'
  ) then
    raise exception 'Outstanding provider clarification requires seeker reply' using errcode = '23505';
  end if;

  if p_action = 'ACCEPT' then
    if r.state <> 'reserved' then
      raise exception 'Invalid provider transition' using errcode = '22023';
    end if;
    perform public.whatsmedi_supply_authority(
      (select service_id from public.whatsmedi_supply_slots where id = r.slot_id and account_id = p_account)
    );
    if r.reservation_expires_at <= now() then
      raise exception 'Reservation expired' using errcode = '23505';
    end if;
    next_state := 'accepted';
  elsif p_action = 'REJECT' then
    if r.state <> 'reserved' then
      raise exception 'Invalid provider transition' using errcode = '22023';
    end if;
    next_state := 'rejected';
  elsif p_action = 'COMPLETE' then
    if r.state <> 'accepted' then
      raise exception 'Invalid provider transition' using errcode = '22023';
    end if;
    next_state := 'completed';
  elsif p_action = 'UPDATE_STATUS' then
    if not ((r.state = 'reserved' and next_state in ('cancelled','failed'))
         or (r.state = 'accepted' and next_state in ('cancelled','failed'))) then
      raise exception 'Invalid provider transition' using errcode = '22023';
    end if;
  elsif p_action = 'REQUEST_CLARIFICATION' then
    if r.state <> 'reserved' then
      raise exception 'Invalid provider transition' using errcode = '22023';
    end if;
    if r.reservation_expires_at <= now() then
      raise exception 'Reservation expired' using errcode = '23505';
    end if;
  end if;

  if p_action = 'REQUEST_CLARIFICATION' then
    insert into public.whatsmedi_provider_request_interactions(
      account_id, request_id, person_id, provider_id, interaction_type, state,
      request_version, question, command_key, created_by
    ) values (
      r.account_id, r.id, r.person_id, r.provider_id, 'clarification',
      'awaiting_seeker_reply', r.version + 1, clarification_question, p_key, p_actor
    ) returning id into clarification_id;
    update public.whatsmedi_provider_requests
       set version = version + 1, updated_at = now()
     where id = r.id and provider_account_id = p_account;
    update public.whatsmedi_appointments
       set metadata = metadata || jsonb_build_object(
             'bookingState', r.state,
             'providerStatus', r.state,
             'providerActor', p_actor,
             'providerEvidence', trim(p_evidence),
             'providerAction', p_action,
             'clarification', jsonb_build_object(
               'status', 'awaiting_seeker_reply',
                'interactionId', clarification_id,
               'version', r.version + 1,
               'providerActor', p_actor
             )
           ),
           updated_at = now()
     where id = r.appointment_id and account_id = r.account_id;
    insert into public.whatsmedi_health_events(
      account_id, person_id, event_type, title, metadata, source,
      source_reference, verification_status, occurred_at, recorded_by
    ) values (
      r.account_id, r.person_id, 'provider_operational_state',
      'Provider requested clarification',
      jsonb_build_object(
        'gate','5','requestId',r.id,'executionId',r.id,
        'providerId',r.provider_id,'providerActor',p_actor,
        'providerAction',p_action,'providerState',r.state,
        'version',r.version + 1,'correlationId',r.correlation_id,
        'evidenceReference',trim(p_evidence),
        'clarification',jsonb_build_object(
          'status','awaiting_seeker_reply','interactionId',clarification_id
        ),
        'fulfilmentIndependentlyVerified',false
      ),
      'provider_entered', r.id::text, 'verified', now(), p_actor
    ) returning id into event_id;
    update public.whatsmedi_appointments
       set metadata = metadata || jsonb_build_object(
             'clarification', coalesce(metadata->'clarification','{}'::jsonb)
               || jsonb_build_object('eventId',event_id)
           ),
           updated_at = now()
     where id = r.appointment_id and account_id = r.account_id;
    result := jsonb_build_object(
      'requestId',r.id,'state',r.state,'version',r.version + 1,
      'action',p_action,'eventId',event_id,'actorId',p_actor,
      'correlationId',r.correlation_id,'clarificationId',clarification_id
    );
  else
    update public.whatsmedi_provider_requests
       set state = next_state, version = version + 1, updated_at = now()
     where id = r.id and provider_account_id = p_account;
    update public.whatsmedi_appointments
       set status = case next_state
             when 'accepted' then 'confirmed'
             when 'completed' then 'completed'
             else 'cancelled'
           end,
           metadata = metadata || jsonb_build_object(
             'bookingState',next_state,'providerStatus',next_state,
             'providerActor',p_actor,'providerEvidence',trim(p_evidence),
             'providerAction',p_action
           ),
           updated_at = now()
     where id = r.appointment_id and account_id = r.account_id;
    insert into public.whatsmedi_health_events(
      account_id, person_id, event_type, title, metadata, source,
      source_reference, verification_status, occurred_at, recorded_by
    ) values (
      r.account_id, r.person_id, 'provider_operational_state',
      'Provider request ' || next_state,
      jsonb_build_object(
        'gate','5','requestId',r.id,'executionId',r.id,
        'providerId',r.provider_id,'providerActor',p_actor,
        'providerAction',p_action,'providerState',next_state,
        'version',r.version + 1,'correlationId',r.correlation_id,
        'evidenceReference',trim(p_evidence),
        'fulfilmentIndependentlyVerified',false
      ),
      'provider_entered', r.id::text, 'verified', now(), p_actor
    ) returning id into event_id;
    result := jsonb_build_object(
      'requestId',r.id,'state',next_state,'version',r.version + 1,
      'action',p_action,'eventId',event_id,'actorId',p_actor,
      'correlationId',r.correlation_id
    );
  end if;

  insert into public.whatsmedi_operational_commands(
    account_id, command_key, actor_id, operation, payload, result
  ) values (
    p_account, p_key, p_actor, 'provider.request_action', payload, result
  );
  return result;
end $$;

create or replace function public.whatsmedi_seeker_reply_to_provider_clarification(
  p_account uuid,
  p_actor uuid,
  p_request uuid,
  p_key text,
  p_version integer,
  p_clarification_event uuid,
  p_reply text
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  r public.whatsmedi_provider_requests;
  appointment public.whatsmedi_appointments;
  clarification public.whatsmedi_provider_request_interactions;
  prior public.whatsmedi_operational_commands;
  response_event uuid;
  result jsonb;
  payload jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode = '42501';
  end if;
  select * into strict r from public.whatsmedi_provider_requests where id = p_request;
  if r.account_id is distinct from p_account then
    raise exception 'Request outside account' using errcode = '42501';
  end if;
  perform public.whatsmedi_supply_consent(r.account_id, r.person_id);
  if nullif(trim(p_key), '') is null then
    raise exception 'Command key required' using errcode = '22023';
  end if;
  if nullif(trim(p_reply), '') is null or length(trim(p_reply)) > 2000 then
    raise exception 'Clarification reply required' using errcode = '22023';
  end if;
  -- The caller identity is server-derived, but this database check binds it
  -- again to the original seeker conversation and owned person mapping.
  if not exists (
    select 1
      from public.messages m
      join public.conversations c
        on c.id = m.conversation_id and c.account_id = r.account_id
      join public.whatsmedi_contact_mappings mapping
        on mapping.account_id = r.account_id
       and mapping.external_contact_id = c.contact_id::text
       and mapping.person_id = r.person_id
     where m.message_id = r.correlation_id
       and m.sender_type = 'customer'
       and c.user_id = p_actor
  ) then
    raise exception 'Seeker conversation ownership required' using errcode = '42501';
  end if;
  select * into strict clarification
    from public.whatsmedi_provider_request_interactions
   where id = p_clarification_event
     and account_id = r.account_id
     and request_id = r.id
     and person_id = r.person_id
     and provider_id = r.provider_id
     and interaction_type = 'clarification';
  payload := jsonb_build_object(
    'requestId',r.id,'version',p_version,
    'clarificationEventId',p_clarification_event,
    'reply',trim(p_reply)
  );
  perform pg_advisory_xact_lock(hashtextextended(p_account::text || p_key, 0));
  select * into prior
    from public.whatsmedi_operational_commands
   where account_id = p_account and command_key = p_key;
  if prior.command_key is not null then
    if prior.actor_id <> p_actor
       or prior.operation <> 'seeker.provider_clarification_reply'
       or prior.payload <> payload then
      raise exception 'Command conflict' using errcode = '23505';
    end if;
    return prior.result;
  end if;
  select * into strict r
    from public.whatsmedi_provider_requests
   where id = p_request and account_id = p_account for update;
  if r.version is distinct from p_version then
    raise exception 'Stale request' using errcode = '23505';
  end if;
  if r.state <> 'reserved' then
    raise exception 'Invalid seeker clarification transition' using errcode = '22023';
  end if;
  if r.reservation_expires_at <= now() then
    raise exception 'Reservation expired' using errcode = '23505';
  end if;
  select * into strict clarification
    from public.whatsmedi_provider_request_interactions
   where id = p_clarification_event
     and account_id = r.account_id
     and request_id = r.id
     and person_id = r.person_id
     and provider_id = r.provider_id
     and interaction_type = 'clarification'
     and state = 'awaiting_seeker_reply'
   for update;
  select * into strict appointment
    from public.whatsmedi_appointments
   where id = r.appointment_id and account_id = r.account_id for update;
  if appointment.metadata#>>'{clarification,interactionId}' is distinct from p_clarification_event::text
     or appointment.metadata#>>'{clarification,status}' is distinct from 'awaiting_seeker_reply' then
    raise exception 'Clarification unavailable' using errcode = '23505';
  end if;
  update public.whatsmedi_provider_requests
     set version = version + 1, updated_at = now()
   where id = r.id and account_id = p_account;
  update public.whatsmedi_provider_request_interactions
     set state = 'seeker_replied', updated_at = now()
   where id = clarification.id
     and state = 'awaiting_seeker_reply';
  if not found then
    raise exception 'Clarification unavailable' using errcode = '23505';
  end if;
  insert into public.whatsmedi_provider_request_interactions(
    account_id, request_id, person_id, provider_id, parent_interaction_id,
    interaction_type, state, request_version, reply, command_key, created_by
  ) values (
    r.account_id, r.id, r.person_id, r.provider_id, clarification.id,
    'clarification_reply', 'seeker_replied', r.version + 1,
    trim(p_reply), p_key, p_actor
  );
  insert into public.whatsmedi_health_events(
    account_id, person_id, event_type, title, metadata, source,
    source_reference, verification_status, occurred_at, recorded_by
  ) values (
    r.account_id, r.person_id, 'provider_operational_state',
    'Seeker replied to provider clarification',
    jsonb_build_object(
      'gate','5','requestId',r.id,'executionId',r.id,
      'providerId',r.provider_id,'providerAction','CLARIFICATION_REPLY',
      'providerState',r.state,'version',r.version + 1,
      'correlationId',r.correlation_id,
      'clarificationId',p_clarification_event,
      'clarification',jsonb_build_object(
        'status','seeker_replied','interactionId',p_clarification_event
      ),
      'fulfilmentIndependentlyVerified',false
    ),
    'self_reported', r.id::text, 'verified', now(), p_actor
  ) returning id into response_event;
  update public.whatsmedi_appointments
     set metadata = metadata || jsonb_build_object(
           'clarification', coalesce(metadata->'clarification','{}'::jsonb)
             || jsonb_build_object(
               'status','seeker_replied',
               'replyEventId',response_event,
               'replyRecordedAt',now(),
               'seekerActor',p_actor
             )
         ),
         updated_at = now()
   where id = appointment.id and account_id = r.account_id;
  result := jsonb_build_object(
    'requestId',r.id,'state',r.state,'version',r.version + 1,
    'action','CLARIFICATION_REPLY','eventId',response_event,
    'clarificationId',p_clarification_event,
    'correlationId',r.correlation_id
  );
  insert into public.whatsmedi_operational_commands(
    account_id, command_key, actor_id, operation, payload, result
  ) values (
    p_account, p_key, p_actor, 'seeker.provider_clarification_reply', payload, result
  );
  return result;
end $$;

-- Provider inbox remains the single provider read surface.  It projects only
-- the clarification belonging to the authenticated provider's own request.
create or replace function public.whatsmedi_provider_inbox(
  p_account uuid,
  p_actor uuid,
  p_provider uuid
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare result jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode = '42501';
  end if;
  perform public.whatsmedi_supply_owner(p_account,p_actor,p_provider);
  select coalesce(jsonb_agg(jsonb_build_object(
    'requestId',r.id,'state',r.state,'version',r.version,
    'reservationExpiresAt',r.reservation_expires_at,
    'reservationExpired',r.state='reserved' and r.reservation_expires_at<=now(),
    'correlationId',r.correlation_id,'serviceId',a.service_id,
    'startsAt',a.starts_at,'endsAt',a.ends_at,'timezone',a.timezone,
    'clarification', clarification.value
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
       order by response.created_at desc, response.id desc
       limit 1
    ) reply on true
    where requested.account_id=r.account_id
      and requested.person_id=r.person_id
      and requested.provider_id=r.provider_id
      and requested.request_id=r.id
      and requested.interaction_type='clarification'
    order by requested.created_at desc, requested.id desc
    limit 1
  ) clarification on true
  where r.provider_account_id=p_account and r.provider_id=p_provider
    and exists(select 1 from public.whatsmedi_action_executions e where e.id=r.id and e.status='completed' and e.result->>'status'='completed')
    and exists(select 1 from public.whatsmedi_person_accounts pa where pa.account_id=r.account_id and pa.person_id=r.person_id and pa.status='active')
    and exists(select 1 from public.whatsmedi_person_authorizations c where c.account_id=r.account_id and c.person_id=r.person_id and c.actor_type='patient' and c.actor_id=r.person_id::text and c.relationship='self' and c.purpose='appointment_booking' and c.status='active' and c.granted_at<=now() and (c.expires_at is null or c.expires_at>now()));
  return result;
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure sig
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public'
     and p.proname in (
       'whatsmedi_provider_request_action',
       'whatsmedi_seeker_reply_to_provider_clarification',
       'whatsmedi_provider_inbox'
     )
  loop
    execute format('revoke all on function %s from public, anon, authenticated',f.sig);
    execute format('grant execute on function %s to service_role',f.sig);
  end loop;
end $$;

commit;
