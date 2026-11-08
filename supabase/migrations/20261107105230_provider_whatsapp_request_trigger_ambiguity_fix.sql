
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
  v_service_id uuid;
  v_profile public.whatsmedi_provider_service_profiles;
begin
  select user_id into provider_user
  from public.whatsmedi_providers
  where id=new.provider_id and account_id=new.provider_account_id;

  if provider_user is null then return new; end if;

  select sl.service_id into v_service_id
  from public.whatsmedi_supply_slots sl
  where sl.id=new.slot_id;

  select sp.* into v_profile
  from public.whatsmedi_provider_service_profiles sp
  where sp.service_id=v_service_id;

  if tg_op='INSERT' then
    event_type:='REQUEST_RECEIVED';
  elsif new.state is distinct from old.state then
    event_type:=case
      when new.state='completed' then 'COMPLETION_UPDATE'
      when new.state in ('failed','rejected','cancelled') then 'RECOVERY_UPDATE'
      when v_profile.workflow_kind='ORDER' then 'ORDER_UPDATE'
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
      'serviceId',v_service_id,
      'workflowKind',v_profile.workflow_kind,
      'transactionMode',v_profile.transaction_mode,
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
