
create or replace function public.whatsmedi_provider_activation_whatsapp_sync()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  provider_user uuid;
  event_type text;
  key text;
begin
  select user_id into provider_user
  from public.whatsmedi_providers
  where id=new.provider_id and account_id=new.account_id;

  if provider_user is null then return new; end if;

  if tg_op='INSERT' then
    event_type:='ONBOARDING_STARTED';
  elsif new.verification_status is distinct from old.verification_status then
    event_type:='VERIFICATION_UPDATE';
  else
    event_type:='ONBOARDING_ACTION_REQUIRED';
  end if;

  key:='provider-activation:'||new.provider_id::text||':'||new.lifecycle_state||':'||
       new.verification_status||':'||new.updated_at::text;

  insert into public.whatsmedi_provider_whatsapp_outbox(
    account_id,provider_id,actor_id,event_type,recipient_user_id,
    payload,command_key,correlation_id
  )
  values(
    new.account_id,new.provider_id,new.verification_decided_by,event_type,provider_user,
    jsonb_build_object(
      'lifecycleState',new.lifecycle_state,
      'verificationStatus',new.verification_status,
      'publicListingEnabled',new.public_listing_enabled,
      'regulatedServicesEnabled',new.regulated_services_enabled
    ),
    key,
    'provider-activation:'||new.provider_id::text
  )
  on conflict(account_id,command_key) do nothing;

  return new;
end;
$$;

drop trigger if exists whatsmedi_provider_activation_whatsapp_sync
on public.whatsmedi_provider_activation_profiles;

create trigger whatsmedi_provider_activation_whatsapp_sync
after insert or update of lifecycle_state,verification_status,public_listing_enabled,regulated_services_enabled
on public.whatsmedi_provider_activation_profiles
for each row execute function public.whatsmedi_provider_activation_whatsapp_sync();

create or replace function public.whatsmedi_provider_request_whatsapp_sync()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  provider_user uuid;
  event_type text;
  key text;
  service_id uuid;
  profile public.whatsmedi_provider_service_profiles;
begin
  select user_id into provider_user
  from public.whatsmedi_providers
  where id=new.provider_id and account_id=new.provider_account_id;

  if provider_user is null then return new; end if;

  select s.service_id into service_id
  from public.whatsmedi_supply_slots s
  where s.id=new.slot_id;

  select * into profile
  from public.whatsmedi_provider_service_profiles
  where service_id=service_id;

  if tg_op='INSERT' then
    event_type:='REQUEST_RECEIVED';
  elsif new.state is distinct from old.state then
    event_type:=case
      when new.state='completed' then 'COMPLETION_UPDATE'
      when new.state in ('failed','rejected','cancelled') then 'RECOVERY_UPDATE'
      when profile.workflow_kind='ORDER' then 'ORDER_UPDATE'
      else 'BOOKING_UPDATE'
    end;
  else
    return new;
  end if;

  key:='provider-request:'||new.id::text||':'||new.version::text||':'||event_type;

  insert into public.whatsmedi_provider_whatsapp_outbox(
    account_id,provider_id,request_id,event_type,recipient_user_id,
    payload,command_key,correlation_id
  )
  values(
    new.provider_account_id,new.provider_id,new.id,event_type,provider_user,
    jsonb_build_object(
      'requestId',new.id,
      'state',new.state,
      'version',new.version,
      'personId',new.person_id,
      'serviceId',service_id,
      'workflowKind',profile.workflow_kind,
      'transactionMode',profile.transaction_mode,
      'rematchSequence',new.rematch_sequence,
      'rootRequestId',new.root_request_id,
      'previousRequestId',new.previous_request_id
    ),
    key,
    new.correlation_id
  )
  on conflict(account_id,command_key) do nothing;

  return new;
end;
$$;

drop trigger if exists whatsmedi_provider_request_whatsapp_sync
on public.whatsmedi_provider_requests;

create trigger whatsmedi_provider_request_whatsapp_sync
after insert or update of state,version
on public.whatsmedi_provider_requests
for each row execute function public.whatsmedi_provider_request_whatsapp_sync();

create or replace function public.whatsmedi_provider_interaction_whatsapp_sync()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  provider_account uuid;
  provider_user uuid;
  correlation text;
  key text;
begin
  if new.interaction_type<>'clarification' then return new; end if;

  select r.provider_account_id,r.correlation_id
  into provider_account,correlation
  from public.whatsmedi_provider_requests r
  where r.id=new.request_id;

  select user_id into provider_user
  from public.whatsmedi_providers
  where id=new.provider_id and account_id=provider_account;

  if provider_user is null then return new; end if;

  key:='provider-clarification:'||new.id::text;

  insert into public.whatsmedi_provider_whatsapp_outbox(
    account_id,provider_id,request_id,event_type,recipient_user_id,
    payload,command_key,correlation_id
  )
  values(
    provider_account,new.provider_id,new.request_id,'CLARIFICATION_REQUIRED',provider_user,
    jsonb_build_object(
      'requestId',new.request_id,
      'interactionId',new.id,
      'question',new.question,
      'state',new.state,
      'requestVersion',new.request_version
    ),
    key,correlation
  )
  on conflict(account_id,command_key) do nothing;

  return new;
end;
$$;

drop trigger if exists whatsmedi_provider_interaction_whatsapp_sync
on public.whatsmedi_provider_request_interactions;

create trigger whatsmedi_provider_interaction_whatsapp_sync
after insert
on public.whatsmedi_provider_request_interactions
for each row execute function public.whatsmedi_provider_interaction_whatsapp_sync();
