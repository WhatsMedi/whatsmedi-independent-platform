
create or replace function public.whatsmedi_provider_service_profile_whatsapp_sync()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  provider_user uuid;
  key text;
begin
  select user_id into provider_user
  from public.whatsmedi_providers
  where id=new.provider_id and account_id=new.account_id;

  if provider_user is null then return new; end if;

  key:='provider-service-profile:'||new.service_id::text||':'||new.updated_at::text;

  insert into public.whatsmedi_provider_whatsapp_outbox(
    account_id,provider_id,event_type,recipient_user_id,payload,command_key,correlation_id
  )
  values(
    new.account_id,new.provider_id,
    case when new.active then 'SERVICE_PUBLISHED' else 'SERVICE_ACTION_REQUIRED' end,
    provider_user,
    jsonb_build_object(
      'serviceId',new.service_id,
      'offeringKind',new.offering_kind,
      'workflowKind',new.workflow_kind,
      'transactionMode',new.transaction_mode,
      'deliveryChannels',to_jsonb(new.delivery_channels),
      'whatsappEntryEnabled',new.whatsapp_entry_enabled,
      'secureStepRequired',new.secure_step_required,
      'regulated',new.regulated,
      'active',new.active
    ),
    key,
    'provider-service:'||new.service_id::text
  )
  on conflict(account_id,command_key) do nothing;

  return new;
end;
$$;

drop trigger if exists whatsmedi_provider_service_profile_whatsapp_sync
on public.whatsmedi_provider_service_profiles;

create trigger whatsmedi_provider_service_profile_whatsapp_sync
after insert or update
on public.whatsmedi_provider_service_profiles
for each row execute function public.whatsmedi_provider_service_profile_whatsapp_sync();

create or replace function public.whatsmedi_provider_whatsapp_outbox_claim(
  p_limit integer default 20
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  result jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  if p_limit<1 or p_limit>100 then
    raise exception 'Claim limit out of range' using errcode='22023';
  end if;

  with candidates as (
    select id
    from public.whatsmedi_provider_whatsapp_outbox
    where status='QUEUED'
    order by created_at,id
    for update skip locked
    limit p_limit
  ),
  claimed as (
    update public.whatsmedi_provider_whatsapp_outbox o
    set status='SENDING'
    from candidates c
    where o.id=c.id
    returning o.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'outboxId',id,
    'accountId',account_id,
    'providerId',provider_id,
    'recipientUserId',recipient_user_id,
    'requestId',request_id,
    'eventType',event_type,
    'templateKey',template_key,
    'payload',payload,
    'correlationId',correlation_id,
    'createdAt',created_at
  ) order by created_at,id),'[]'::jsonb)
  into result
  from claimed;

  return result;
end;
$$;

revoke execute on function public.whatsmedi_provider_whatsapp_outbox_claim(integer)
from public, anon, authenticated;
grant execute on function public.whatsmedi_provider_whatsapp_outbox_claim(integer)
to service_role;

create or replace function public.whatsmedi_provider_whatsapp_outbox_result(
  p_outbox uuid,
  p_status text,
  p_transport_reference text,
  p_error_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  row public.whatsmedi_provider_whatsapp_outbox;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  if p_status not in ('SENT','FAILED') then
    raise exception 'Transport result must be SENT or FAILED' using errcode='22023';
  end if;

  select * into strict row
  from public.whatsmedi_provider_whatsapp_outbox
  where id=p_outbox
  for update;

  if row.status='SENT' then
    return jsonb_build_object('outboxId',row.id,'status','SENT','replayed',true);
  end if;

  if row.status<>'SENDING' then
    raise exception 'Claimed WhatsApp outbox item required' using errcode='23505';
  end if;

  update public.whatsmedi_provider_whatsapp_outbox
  set status=p_status,
      sent_at=case when p_status='SENT' then now() else null end,
      payload=payload||jsonb_build_object(
        'transportReference',p_transport_reference,
        'transportErrorCode',p_error_code
      )
  where id=p_outbox;

  insert into public.whatsmedi_ai_audit(
    account_id,correlation_id,action,metadata
  )
  values(
    row.account_id,row.correlation_id,'provider.whatsapp.transport_result',
    jsonb_build_object(
      'outboxId',row.id,
      'providerId',row.provider_id,
      'eventType',row.event_type,
      'status',p_status,
      'transportReference',p_transport_reference,
      'errorCode',p_error_code
    )
  );

  return jsonb_build_object(
    'outboxId',row.id,
    'status',p_status,
    'transportReference',p_transport_reference,
    'replayed',false
  );
end;
$$;

revoke execute on function public.whatsmedi_provider_whatsapp_outbox_result(uuid,text,text,text)
from public, anon, authenticated;
grant execute on function public.whatsmedi_provider_whatsapp_outbox_result(uuid,text,text,text)
to service_role;
