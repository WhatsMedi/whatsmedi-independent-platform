
alter table public.whatsmedi_provider_service_profiles
  add column if not exists queue_enabled boolean not null default false,
  add column if not exists doctor_mode_enabled boolean not null default false,
  add column if not exists reception_enabled boolean not null default false;

create table if not exists public.whatsmedi_provider_queue_entries (
  id uuid primary key default gen_random_uuid(),
  provider_account_id uuid not null,
  provider_id uuid not null references public.whatsmedi_providers(id) on delete restrict,
  service_id uuid not null references public.whatsmedi_services(id) on delete restrict,
  request_id uuid not null unique references public.whatsmedi_provider_requests(id) on delete restrict,
  appointment_id uuid not null references public.whatsmedi_appointments(id) on delete restrict,
  person_id uuid not null,
  queue_day date not null,
  token_number integer not null check (token_number > 0),
  state text not null default 'WAITING'
    check (state in ('WAITING','CALLED','IN_SERVICE','COMPLETED','CANCELLED','NO_SHOW')),
  checked_in_at timestamptz not null default now(),
  called_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  correlation_id text not null
);

create unique index if not exists whatsmedi_provider_queue_token_unique
  on public.whatsmedi_provider_queue_entries(
    provider_account_id,provider_id,queue_day,token_number
  );

create index if not exists whatsmedi_provider_queue_active_idx
  on public.whatsmedi_provider_queue_entries(provider_account_id,provider_id,state,checked_in_at);

alter table public.whatsmedi_provider_queue_entries enable row level security;

create or replace function public.whatsmedi_provider_queue_checkin(
  p_account uuid,
  p_actor uuid,
  p_request uuid,
  p_key text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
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
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  if nullif(trim(p_key),'') is null then
    raise exception 'Command key required' using errcode='22023';
  end if;

  select * into strict r
  from public.whatsmedi_provider_requests
  where id=p_request;

  if r.provider_account_id is distinct from p_account then
    raise exception 'Request outside provider account' using errcode='42501';
  end if;

  perform public.whatsmedi_supply_owner(p_account,p_actor,r.provider_id);

  if r.state<>'accepted' then
    raise exception 'Accepted provider request required' using errcode='22023';
  end if;

  select * into strict s
  from public.whatsmedi_supply_slots
  where id=r.slot_id and account_id=p_account;

  select * into profile
  from public.whatsmedi_provider_service_profiles
  where service_id=s.service_id and active;

  if profile.service_id is null or not profile.queue_enabled then
    raise exception 'Queue not enabled for service' using errcode='22023';
  end if;

  qday := (now() at time zone coalesce(s.timezone,'UTC'))::date;
  payload:=jsonb_build_object('requestId',p_request,'queueDay',qday);

  perform pg_advisory_xact_lock(
    hashtextextended('provider-queue:'||p_account::text||':'||r.provider_id::text||':'||qday::text,0)
  );

  select * into prior
  from public.whatsmedi_operational_commands
  where account_id=p_account and command_key=p_key;

  if prior.command_key is not null then
    if prior.actor_id<>p_actor or prior.operation<>'provider.queue_checkin'
       or prior.payload<>payload then
      raise exception 'Command conflict' using errcode='23505';
    end if;
    return prior.result;
  end if;

  if exists(select 1 from public.whatsmedi_provider_queue_entries where request_id=p_request) then
    select jsonb_build_object(
      'queueEntryId',id,'tokenNumber',token_number,'state',state,'queueDay',queue_day,'replayed',true
    )
    into result
    from public.whatsmedi_provider_queue_entries
    where request_id=p_request;

    insert into public.whatsmedi_operational_commands(
      account_id,command_key,actor_id,operation,payload,result
    ) values(
      p_account,p_key,p_actor,'provider.queue_checkin',payload,result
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
    'queueEntryId',qid,'tokenNumber',token,'state','WAITING','queueDay',qday,'replayed',false
  );

  insert into public.whatsmedi_operational_commands(
    account_id,command_key,actor_id,operation,payload,result
  ) values(
    p_account,p_key,p_actor,'provider.queue_checkin',payload,result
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

revoke execute on function public.whatsmedi_provider_queue_checkin(uuid,uuid,uuid,text)
from public,anon,authenticated;
grant execute on function public.whatsmedi_provider_queue_checkin(uuid,uuid,uuid,text)
to service_role;

create or replace function public.whatsmedi_provider_queue_transition(
  p_account uuid,
  p_actor uuid,
  p_queue uuid,
  p_state text,
  p_key text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  q public.whatsmedi_provider_queue_entries;
  prior public.whatsmedi_operational_commands;
  payload jsonb;
  result jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  if p_state not in ('CALLED','IN_SERVICE','COMPLETED','CANCELLED','NO_SHOW') then
    raise exception 'Unsupported queue transition' using errcode='22023';
  end if;
  if nullif(trim(p_key),'') is null then
    raise exception 'Command key required' using errcode='22023';
  end if;

  select * into strict q
  from public.whatsmedi_provider_queue_entries
  where id=p_queue
  for update;

  if q.provider_account_id is distinct from p_account then
    raise exception 'Queue entry outside account' using errcode='42501';
  end if;

  perform public.whatsmedi_supply_owner(p_account,p_actor,q.provider_id);

  if not (
    (q.state='WAITING' and p_state in ('CALLED','CANCELLED','NO_SHOW'))
    or (q.state='CALLED' and p_state in ('IN_SERVICE','CANCELLED','NO_SHOW'))
    or (q.state='IN_SERVICE' and p_state in ('COMPLETED','CANCELLED'))
  ) then
    raise exception 'Invalid queue transition' using errcode='22023';
  end if;

  payload:=jsonb_build_object('queueEntryId',p_queue,'state',p_state);
  perform pg_advisory_xact_lock(hashtextextended(p_account::text||':'||p_key,0));

  select * into prior
  from public.whatsmedi_operational_commands
  where account_id=p_account and command_key=p_key;

  if prior.command_key is not null then
    if prior.actor_id<>p_actor or prior.operation<>'provider.queue_transition'
       or prior.payload<>payload then
      raise exception 'Command conflict' using errcode='23505';
    end if;
    return prior.result;
  end if;

  update public.whatsmedi_provider_queue_entries
  set state=p_state,
      called_at=case when p_state='CALLED' then coalesce(called_at,now()) else called_at end,
      started_at=case when p_state='IN_SERVICE' then coalesce(started_at,now()) else started_at end,
      completed_at=case when p_state='COMPLETED' then coalesce(completed_at,now()) else completed_at end,
      updated_at=now()
  where id=p_queue;

  result:=jsonb_build_object(
    'queueEntryId',p_queue,'state',p_state,'requestId',q.request_id
  );

  insert into public.whatsmedi_operational_commands(
    account_id,command_key,actor_id,operation,payload,result
  ) values(
    p_account,p_key,p_actor,'provider.queue_transition',payload,result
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

revoke execute on function public.whatsmedi_provider_queue_transition(uuid,uuid,uuid,text,text)
from public,anon,authenticated;
grant execute on function public.whatsmedi_provider_queue_transition(uuid,uuid,uuid,text,text)
to service_role;
