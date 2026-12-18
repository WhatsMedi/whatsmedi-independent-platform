-- REVIEW ONLY; not a migration. Generated from local queue-safety candidate.
-- Requires reception-authority candidate and canonical consent/outbox helpers.
-- No grants are widened for dependency helpers or tables. Verify actual ACLs.
-- These candidate routines must NOT be activated alongside old owner-only writers
-- before lock-order, permission, and multi-session concurrency review.
begin;
create or replace function public.whatsmedi_reception_queue_checkin(
  p_account uuid,
  p_actor uuid,
  p_provider uuid,
  p_service uuid,
  p_request uuid,
  p_key text
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
declare
  r public.whatsmedi_provider_requests;
  s public.whatsmedi_supply_slots;
  profile public.whatsmedi_provider_service_profiles;
  prior public.whatsmedi_operational_commands;
  token integer;
  qid uuid;
  qday date;
  payload jsonb;
  result jsonb;
begin
  if current_user <> 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  if p_key is null or p_key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Command key required' using errcode='22023';
  end if;

  perform public.whatsmedi_reception_authorize(p_account,p_provider,p_service,p_actor,'CHECK_IN');
  select * into r
  from public.whatsmedi_provider_requests
  where id=p_request and provider_account_id=p_account and provider_id=p_provider
  for update;

  if not found or r.provider_account_id is distinct from p_account then
    raise exception 'Request outside provider account' using errcode='42501';
  end if;

  select * into s from public.whatsmedi_supply_slots
  where id=r.slot_id and account_id=p_account and service_id=p_service for share;
  if not found then raise exception 'Service resource unavailable' using errcode='42501'; end if;
  perform public.whatsmedi_supply_consent(r.account_id,r.person_id);

  -- Serialize command identity before deriving today's queue date.
  perform pg_advisory_xact_lock(hashtextextended(p_account::text||':'||p_key,0));
  select * into prior from public.whatsmedi_operational_commands
  where account_id=p_account and command_key=p_key;
  if prior.command_key is not null then
    -- Accept historical receipts whose payload also contains queueDay. Day is
    -- receipt metadata, not a caller input and must not invalidate a retry.
    if prior.actor_id is distinct from p_actor or prior.operation is distinct from 'provider.reception_checkin'
       or prior.payload->>'requestId' is distinct from p_request::text
       or prior.payload->>'providerId' is distinct from p_provider::text
       or prior.payload->>'serviceId' is distinct from p_service::text then
      raise exception 'Command conflict' using errcode='23505';
    end if;
    return prior.result;
  end if;

  if r.state<>'accepted' then
    raise exception 'Accepted provider request required' using errcode='22023';
  end if;

  select * into profile
  from public.whatsmedi_provider_service_profiles
  where service_id=s.service_id and account_id=p_account and provider_id=r.provider_id and active
  for share;

  if profile.service_id is null or not profile.queue_enabled then
    raise exception 'Queue not enabled for service' using errcode='22023';
  end if;

  qday := (now() at time zone coalesce(s.timezone,'UTC'))::date;
  payload:=jsonb_build_object('requestId',p_request,'providerId',p_provider,'serviceId',p_service,'queueDay',qday);

  perform pg_advisory_xact_lock(
    hashtextextended('provider-queue:'||p_account::text||':'||r.provider_id::text||':'||qday::text,0)
  );

  if exists(select 1 from public.whatsmedi_provider_queue_entries where request_id=p_request and provider_account_id=p_account and provider_id=p_provider and service_id=p_service) then
    select jsonb_build_object(
      'queueEntryId',id,'tokenNumber',token_number,'state',state,'queueDay',queue_day,'replayed',true,
      'providerId',p_provider,'serviceId',p_service,'commandKey',p_key
    )
    into result
    from public.whatsmedi_provider_queue_entries
    where request_id=p_request and provider_account_id=p_account and provider_id=p_provider and service_id=p_service;
    if result->>'state' is distinct from 'WAITING' then raise exception 'Queue already progressed; refresh' using errcode='23505'; end if;

    insert into public.whatsmedi_operational_commands(
      account_id,command_key,actor_id,operation,payload,result
    ) values(
      p_account,p_key,p_actor,'provider.reception_checkin',payload,result
    );
    return result;
  end if;

  select coalesce(max(token_number),0)+1
  into token
  from public.whatsmedi_provider_queue_entries
  where provider_account_id=p_account
    and provider_id=r.provider_id
    and queue_day=qday;

  insert into public.whatsmedi_provider_queue_entries(
    provider_account_id,provider_id,service_id,request_id,appointment_id,
    person_id,queue_day,token_number,state,correlation_id
  )
  values(
    p_account,r.provider_id,s.service_id,r.id,r.appointment_id,
    r.person_id,qday,token,'WAITING',r.correlation_id
  )
  returning id into qid;

  result:=jsonb_build_object(
    'queueEntryId',qid,'tokenNumber',token,'state','WAITING','queueDay',qday,'replayed',false,
    'providerId',p_provider,'serviceId',p_service,'commandKey',p_key
  );

  insert into public.whatsmedi_operational_commands(
    account_id,command_key,actor_id,operation,payload,result
  ) values(
    p_account,p_key,p_actor,'provider.reception_checkin',payload,result
  );

  perform public.whatsmedi_provider_whatsapp_enqueue(
    p_account,r.provider_id,p_actor,r.id,'BOOKING_UPDATE',null,
    jsonb_build_object(
      'requestId',r.id,'queueEntryId',qid,'tokenNumber',token,
      'queueState','WAITING','queueDay',qday
    ),
    'provider-queue-checkin:'||qid::text,
    r.correlation_id
  );

  return result;
end;
$$;

revoke execute on function public.whatsmedi_reception_queue_checkin(uuid,uuid,uuid,uuid,uuid,text)
from public,anon,authenticated;
grant execute on function public.whatsmedi_reception_queue_checkin(uuid,uuid,uuid,uuid,uuid,text)
to service_role;

create or replace function public.whatsmedi_reception_queue_transition(
  p_account uuid,
  p_actor uuid,
  p_provider uuid,
  p_service uuid,
  p_queue uuid,
  p_state text,
  p_key text
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
declare
  q public.whatsmedi_provider_queue_entries;
  r public.whatsmedi_provider_requests;
  prior public.whatsmedi_operational_commands;
  payload jsonb;
  result jsonb;
  v_authority text;
begin
  if current_user <> 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  if p_state is null or p_state not in ('CALLED','IN_SERVICE','COMPLETED','CANCELLED','NO_SHOW') then
    raise exception 'Unsupported queue transition' using errcode='22023';
  end if;
  if p_key is null or p_key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Command key required' using errcode='22023';
  end if;

  v_authority:=public.whatsmedi_reception_authorize(p_account,p_provider,p_service,p_actor,
    case p_state when 'CALLED' then 'CALL' when 'CANCELLED' then 'CANCEL' when 'NO_SHOW' then 'NO_SHOW'
      when 'IN_SERVICE' then 'START' when 'COMPLETED' then 'COMPLETE' end);
  -- Use the same request-before-queue lock order as check-in.
  select * into q from public.whatsmedi_provider_queue_entries
  where id=p_queue and provider_account_id=p_account and provider_id=p_provider and service_id=p_service;
  if not found then raise exception 'Queue entry unavailable' using errcode='42501'; end if;
  select * into r from public.whatsmedi_provider_requests
  where id=q.request_id and provider_account_id=p_account
    and provider_id=q.provider_id and person_id=q.person_id and appointment_id=q.appointment_id
  for update;
  if not found then raise exception 'Queue request unavailable' using errcode='42501'; end if;
  select * into q from public.whatsmedi_provider_queue_entries
  where id=p_queue and provider_account_id=p_account and provider_id=p_provider and service_id=p_service and request_id=r.id
  for update;
  if not found then raise exception 'Queue entry unavailable' using errcode='42501'; end if;

  if q.provider_account_id is distinct from p_account then
    raise exception 'Queue entry outside account' using errcode='42501';
  end if;

  perform 1 from public.whatsmedi_supply_slots where id=r.slot_id and account_id=p_account and service_id=p_service for share;
  if not found then raise exception 'Service resource unavailable' using errcode='42501'; end if;
  perform public.whatsmedi_supply_consent(r.account_id,r.person_id);

  payload:=jsonb_build_object('queueEntryId',p_queue,'state',p_state,'providerId',p_provider,'serviceId',p_service);
  perform pg_advisory_xact_lock(hashtextextended(p_account::text||':'||p_key,0));

  select * into prior
  from public.whatsmedi_operational_commands
  where account_id=p_account and command_key=p_key;

  if prior.command_key is not null then
    if prior.actor_id is distinct from p_actor or prior.operation is distinct from 'provider.reception_transition'
       or prior.payload is distinct from payload then
      raise exception 'Command conflict' using errcode='23505';
    end if;
    return prior.result;
  end if;

  -- Recheck mutable state only for a new command; receipt replay above is
  -- deliberately independent of later state changes.
  if r.state<>'accepted' then
    raise exception 'Accepted provider request required' using errcode='22023';
  end if;
  if q.state='IN_SERVICE' and p_state='CANCELLED' and v_authority is distinct from 'owner' then
    raise exception 'Active consultation cancellation requires provider ownership' using errcode='42501';
  end if;
  if not (
    (q.state='WAITING' and p_state in ('CALLED','CANCELLED','NO_SHOW'))
    or (q.state='CALLED' and p_state in ('IN_SERVICE','CANCELLED','NO_SHOW'))
    or (q.state='IN_SERVICE' and p_state in ('COMPLETED','CANCELLED'))
  ) then
    raise exception 'Invalid queue transition' using errcode='22023';
  end if;

  update public.whatsmedi_provider_queue_entries
  set state=p_state,
      called_at=case when p_state='CALLED' then coalesce(called_at,now()) else called_at end,
      started_at=case when p_state='IN_SERVICE' then coalesce(started_at,now()) else started_at end,
      completed_at=case when p_state='COMPLETED' then coalesce(completed_at,now()) else completed_at end,
      updated_at=now()
  where id=p_queue and provider_account_id=p_account and provider_id=p_provider and service_id=p_service;

  result:=jsonb_build_object(
    'queueEntryId',p_queue,'state',p_state,'tokenNumber',q.token_number,'queueDay',q.queue_day,
    'providerId',p_provider,'serviceId',p_service,'commandKey',p_key
  );

  insert into public.whatsmedi_operational_commands(
    account_id,command_key,actor_id,operation,payload,result
  ) values(
    p_account,p_key,p_actor,'provider.reception_transition',payload,result
  );

  perform public.whatsmedi_provider_whatsapp_enqueue(
    p_account,q.provider_id,p_actor,q.request_id,
    case when p_state='COMPLETED' then 'COMPLETION_UPDATE' else 'BOOKING_UPDATE' end,
    null,
    jsonb_build_object(
      'requestId',q.request_id,'queueEntryId',p_queue,
      'tokenNumber',q.token_number,'queueState',p_state,'queueDay',q.queue_day
    ),
    'provider-queue-transition:'||p_queue::text||':'||p_state,
    q.correlation_id
  );

  return result;
end;
$$;

revoke execute on function public.whatsmedi_reception_queue_transition(uuid,uuid,uuid,uuid,uuid,text,text)
from public,anon,authenticated;
grant execute on function public.whatsmedi_reception_queue_transition(uuid,uuid,uuid,uuid,uuid,text,text)
to service_role;


create function public.whatsmedi_reception_queue_read(p_account uuid,p_actor uuid,p_provider uuid,p_service uuid)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,pg_temp as $queue_read$
declare rec record; entries jsonb:='[]'::jsonb;
begin
  if current_user <> 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
  perform public.whatsmedi_reception_authorize(p_account,p_provider,p_service,p_actor,'READ_QUEUE');
  for rec in
    select q.id,q.token_number,q.state,q.queue_day,r.account_id as seeker_account,r.person_id
    from public.whatsmedi_provider_queue_entries q
    join public.whatsmedi_provider_requests r on r.id=q.request_id and r.provider_account_id=q.provider_account_id
      and r.provider_id=q.provider_id and r.person_id=q.person_id and r.appointment_id=q.appointment_id
    join public.whatsmedi_supply_slots s on s.id=r.slot_id and s.account_id=q.provider_account_id and s.service_id=q.service_id
    where q.provider_account_id=p_account and q.provider_id=p_provider and q.service_id=p_service
      and r.state='accepted' and q.state in ('WAITING','CALLED','IN_SERVICE')
      and q.queue_day=(now() at time zone coalesce(s.timezone,'UTC'))::date
    order by q.token_number limit 101 for share of q,r,s
  loop
    if jsonb_array_length(entries)>=100 then raise exception 'Queue exceeds bounded read; pagination required' using errcode='22023'; end if;
    -- Deliberately fail the entire read if any selected row lacks current authorization.
    perform public.whatsmedi_supply_consent(rec.seeker_account,rec.person_id);
    entries:=entries||jsonb_build_array(jsonb_build_object('queueEntryId',rec.id,'tokenNumber',rec.token_number,
      'state',rec.state,'queueDay',rec.queue_day,'providerId',p_provider,'serviceId',p_service));
  end loop;
  return jsonb_build_object('providerId',p_provider,'serviceId',p_service,'entries',entries);
end;
$queue_read$;
revoke all on function public.whatsmedi_reception_queue_read(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.whatsmedi_reception_queue_read(uuid,uuid,uuid,uuid) to service_role;

commit;
