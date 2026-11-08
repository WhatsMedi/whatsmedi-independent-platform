
create table if not exists public.whatsmedi_provider_service_profiles (
  service_id uuid primary key references public.whatsmedi_services(id) on delete cascade,
  account_id uuid not null,
  provider_id uuid not null,
  offering_kind text not null check (offering_kind in ('SERVICE','PRODUCT','BUNDLE','REQUEST_ONLY')),
  workflow_kind text not null check (workflow_kind in (
    'APPOINTMENT','QUOTE','ORDER','DIAGNOSTIC','PROCEDURE','HOME_VISIT',
    'DELIVERY','PICKUP','REMOTE','EMERGENCY','REFERRAL','CARE_COORDINATION','CUSTOM'
  )),
  transaction_mode text not null check (transaction_mode in (
    'BOOKING','REQUEST_THEN_CONFIRM','QUOTE_THEN_ACCEPT','ORDER_THEN_FULFIL','INFORMATION_ONLY'
  )),
  delivery_channels text[] not null default array[]::text[],
  whatsapp_entry_enabled boolean not null default true,
  secure_step_required boolean not null default false,
  regulated boolean not null default false,
  prescription_required boolean not null default false,
  payment_required boolean not null default false,
  provider_confirmation_required boolean not null default true,
  completion_evidence_required boolean not null default true,
  policy jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(policy)='object')
);

create index if not exists whatsmedi_provider_service_profiles_provider_idx
  on public.whatsmedi_provider_service_profiles(account_id,provider_id,active);

alter table public.whatsmedi_provider_service_profiles enable row level security;

create table if not exists public.whatsmedi_provider_whatsapp_outbox (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  provider_id uuid not null,
  actor_id uuid,
  request_id uuid,
  event_type text not null check (event_type in (
    'ONBOARDING_STARTED','ONBOARDING_ACTION_REQUIRED','VERIFICATION_UPDATE',
    'SERVICE_PUBLISHED','SERVICE_ACTION_REQUIRED','REQUEST_RECEIVED',
    'CLARIFICATION_REQUIRED','QUOTE_REQUIRED','BOOKING_UPDATE','ORDER_UPDATE',
    'FULFILMENT_UPDATE','COMPLETION_UPDATE','RECOVERY_UPDATE','FOLLOW_UP_DUE'
  )),
  recipient_user_id uuid,
  direction text not null default 'OUTBOUND' check (direction='OUTBOUND'),
  template_key text,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'QUEUED' check (status in ('QUEUED','SENDING','SENT','FAILED','CANCELLED')),
  command_key text not null,
  correlation_id text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique(account_id,command_key),
  check (jsonb_typeof(payload)='object')
);

create index if not exists whatsmedi_provider_whatsapp_outbox_status_idx
  on public.whatsmedi_provider_whatsapp_outbox(status,created_at);

alter table public.whatsmedi_provider_whatsapp_outbox enable row level security;

create or replace function public.whatsmedi_provider_service_profile_upsert(
  p_account uuid,
  p_actor uuid,
  p_service uuid,
  p_profile jsonb,
  p_key text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  s public.whatsmedi_services;
  prior public.whatsmedi_operational_commands;
  result jsonb;
  provider uuid;
  payload jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  if nullif(trim(p_key),'') is null or jsonb_typeof(p_profile) is distinct from 'object' then
    raise exception 'Command key and profile object required' using errcode='22023';
  end if;

  select * into strict s
  from public.whatsmedi_services
  where id=p_service and account_id=p_account
  for update;

  provider:=s.provider_id;
  perform public.whatsmedi_supply_owner(p_account,p_actor,provider);

  if p_profile->>'offeringKind' not in ('SERVICE','PRODUCT','BUNDLE','REQUEST_ONLY')
     or p_profile->>'workflowKind' not in (
       'APPOINTMENT','QUOTE','ORDER','DIAGNOSTIC','PROCEDURE','HOME_VISIT',
       'DELIVERY','PICKUP','REMOTE','EMERGENCY','REFERRAL','CARE_COORDINATION','CUSTOM'
     )
     or p_profile->>'transactionMode' not in (
       'BOOKING','REQUEST_THEN_CONFIRM','QUOTE_THEN_ACCEPT','ORDER_THEN_FULFIL','INFORMATION_ONLY'
     ) then
    raise exception 'Unsupported provider service profile' using errcode='22023';
  end if;

  payload:=jsonb_build_object('serviceId',p_service,'profile',p_profile);
  perform pg_advisory_xact_lock(hashtextextended(p_account::text||':'||p_key,0));

  select * into prior
  from public.whatsmedi_operational_commands
  where account_id=p_account and command_key=p_key;

  if prior.command_key is not null then
    if prior.actor_id<>p_actor or prior.operation<>'provider.service_profile'
       or prior.payload<>payload then
      raise exception 'Command conflict' using errcode='23505';
    end if;
    return prior.result;
  end if;

  insert into public.whatsmedi_provider_service_profiles(
    service_id,account_id,provider_id,offering_kind,workflow_kind,transaction_mode,
    delivery_channels,whatsapp_entry_enabled,secure_step_required,regulated,
    prescription_required,payment_required,provider_confirmation_required,
    completion_evidence_required,policy,active,updated_at
  )
  values(
    p_service,p_account,provider,
    p_profile->>'offeringKind',
    p_profile->>'workflowKind',
    p_profile->>'transactionMode',
    coalesce(array(select jsonb_array_elements_text(coalesce(p_profile->'deliveryChannels','[]'::jsonb))),array[]::text[]),
    coalesce((p_profile->>'whatsappEntryEnabled')::boolean,true),
    coalesce((p_profile->>'secureStepRequired')::boolean,false),
    coalesce((p_profile->>'regulated')::boolean,false),
    coalesce((p_profile->>'prescriptionRequired')::boolean,false),
    coalesce((p_profile->>'paymentRequired')::boolean,false),
    coalesce((p_profile->>'providerConfirmationRequired')::boolean,true),
    coalesce((p_profile->>'completionEvidenceRequired')::boolean,true),
    coalesce(p_profile->'policy','{}'::jsonb),
    coalesce((p_profile->>'active')::boolean,true),
    now()
  )
  on conflict(service_id) do update set
    offering_kind=excluded.offering_kind,
    workflow_kind=excluded.workflow_kind,
    transaction_mode=excluded.transaction_mode,
    delivery_channels=excluded.delivery_channels,
    whatsapp_entry_enabled=excluded.whatsapp_entry_enabled,
    secure_step_required=excluded.secure_step_required,
    regulated=excluded.regulated,
    prescription_required=excluded.prescription_required,
    payment_required=excluded.payment_required,
    provider_confirmation_required=excluded.provider_confirmation_required,
    completion_evidence_required=excluded.completion_evidence_required,
    policy=excluded.policy,
    active=excluded.active,
    updated_at=now();

  result:=jsonb_build_object(
    'serviceId',p_service,
    'providerId',provider,
    'offeringKind',p_profile->>'offeringKind',
    'workflowKind',p_profile->>'workflowKind',
    'transactionMode',p_profile->>'transactionMode',
    'whatsappEntryEnabled',coalesce((p_profile->>'whatsappEntryEnabled')::boolean,true),
    'active',coalesce((p_profile->>'active')::boolean,true)
  );

  insert into public.whatsmedi_operational_commands(
    account_id,command_key,actor_id,operation,payload,result
  ) values(
    p_account,p_key,p_actor,'provider.service_profile',payload,result
  );

  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(
    p_account,p_key,'provider.service_profile.updated',
    jsonb_build_object('actorId',p_actor,'providerId',provider,'serviceId',p_service,'profile',p_profile)
  );

  return result;
end;
$$;

revoke execute on function public.whatsmedi_provider_service_profile_upsert(uuid,uuid,uuid,jsonb,text)
from public, anon, authenticated;
grant execute on function public.whatsmedi_provider_service_profile_upsert(uuid,uuid,uuid,jsonb,text)
to service_role;

create or replace function public.whatsmedi_provider_whatsapp_enqueue(
  p_account uuid,
  p_provider uuid,
  p_actor uuid,
  p_request uuid,
  p_event_type text,
  p_template_key text,
  p_payload jsonb,
  p_command_key text,
  p_correlation_id text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  provider_user uuid;
  row_id uuid;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  if nullif(trim(p_command_key),'') is null
     or nullif(trim(p_correlation_id),'') is null
     or jsonb_typeof(coalesce(p_payload,'{}'::jsonb))<>'object' then
    raise exception 'Invalid provider WhatsApp outbox command' using errcode='22023';
  end if;

  select user_id into provider_user
  from public.whatsmedi_providers
  where id=p_provider and account_id=p_account and active;

  if provider_user is null then
    raise exception 'Active provider required' using errcode='42501';
  end if;

  insert into public.whatsmedi_provider_whatsapp_outbox(
    account_id,provider_id,actor_id,request_id,event_type,recipient_user_id,
    template_key,payload,command_key,correlation_id
  )
  values(
    p_account,p_provider,p_actor,p_request,p_event_type,provider_user,
    p_template_key,coalesce(p_payload,'{}'::jsonb),p_command_key,p_correlation_id
  )
  on conflict(account_id,command_key) do nothing
  returning id into row_id;

  if row_id is null then
    select id into row_id
    from public.whatsmedi_provider_whatsapp_outbox
    where account_id=p_account and command_key=p_command_key;
  end if;

  return jsonb_build_object('outboxId',row_id,'status','QUEUED','providerId',p_provider);
end;
$$;

revoke execute on function public.whatsmedi_provider_whatsapp_enqueue(
  uuid,uuid,uuid,uuid,text,text,jsonb,text,text
) from public, anon, authenticated;
grant execute on function public.whatsmedi_provider_whatsapp_enqueue(
  uuid,uuid,uuid,uuid,text,text,jsonb,text,text
) to service_role;

create or replace function public.whatsmedi_provider_whatsapp_snapshot(
  p_account uuid,
  p_actor uuid,
  p_provider uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  activation jsonb;
  credentials jsonb;
  services jsonb;
  inbox jsonb;
  outbox jsonb;
  next_actions jsonb:='[]'::jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  perform public.whatsmedi_supply_owner(p_account,p_actor,p_provider);

  select to_jsonb(a) into activation
  from public.whatsmedi_provider_activation_profiles a
  where a.account_id=p_account and a.provider_id=p_provider;

  select coalesce(jsonb_agg(jsonb_build_object(
    'credentialType',c.credential_type,
    'status',c.status,
    'reviewStatus',c.review_status,
    'verifiedAt',c.verified_at
  ) order by c.credential_type),'[]'::jsonb)
  into credentials
  from public.whatsmedi_provider_credentials c
  where c.account_id=p_account and c.provider_id=p_provider;

  select coalesce(jsonb_agg(jsonb_build_object(
    'serviceId',s.id,
    'name',s.name,
    'active',s.active,
    'capability',s.capability_code,
    'deliveryMode',s.delivery_mode,
    'location',s.location_code,
    'durationMinutes',s.duration_minutes,
    'profile',case when sp.service_id is null then null else jsonb_build_object(
      'offeringKind',sp.offering_kind,
      'workflowKind',sp.workflow_kind,
      'transactionMode',sp.transaction_mode,
      'deliveryChannels',to_jsonb(sp.delivery_channels),
      'whatsappEntryEnabled',sp.whatsapp_entry_enabled,
      'secureStepRequired',sp.secure_step_required,
      'regulated',sp.regulated,
      'prescriptionRequired',sp.prescription_required,
      'paymentRequired',sp.payment_required,
      'providerConfirmationRequired',sp.provider_confirmation_required,
      'completionEvidenceRequired',sp.completion_evidence_required,
      'active',sp.active
    ) end
  ) order by s.name,s.id),'[]'::jsonb)
  into services
  from public.whatsmedi_services s
  left join public.whatsmedi_provider_service_profiles sp on sp.service_id=s.id
  where s.account_id=p_account and s.provider_id=p_provider;

  inbox:=public.whatsmedi_provider_inbox(p_account,p_actor,p_provider);

  select coalesce(jsonb_agg(jsonb_build_object(
    'outboxId',o.id,'eventType',o.event_type,'status',o.status,
    'requestId',o.request_id,'templateKey',o.template_key,
    'createdAt',o.created_at,'sentAt',o.sent_at
  ) order by o.created_at desc),'[]'::jsonb)
  into outbox
  from public.whatsmedi_provider_whatsapp_outbox o
  where o.account_id=p_account and o.provider_id=p_provider
  limit 20;

  if activation is null then
    next_actions:=next_actions||jsonb_build_array(jsonb_build_object(
      'action','START_ONBOARDING','surface','WHATSAPP'
    ));
  elsif activation->>'verification_status' is distinct from 'approved' then
    next_actions:=next_actions||jsonb_build_array(jsonb_build_object(
      'action','COMPLETE_VERIFICATION','surface','WHATSAPP_SECURE_LINK'
    ));
  end if;

  if jsonb_array_length(services)=0 then
    next_actions:=next_actions||jsonb_build_array(jsonb_build_object(
      'action','ADD_SERVICE_OR_PRODUCT','surface','WHATSAPP'
    ));
  end if;

  if jsonb_array_length(inbox)>0 then
    next_actions:=next_actions||jsonb_build_array(jsonb_build_object(
      'action','REVIEW_REQUESTS','surface','WHATSAPP'
    ));
  end if;

  return jsonb_build_object(
    'providerId',p_provider,
    'activation',activation,
    'credentials',credentials,
    'services',services,
    'inbox',inbox,
    'whatsappOutbox',outbox,
    'nextActions',next_actions
  );
end;
$$;

revoke execute on function public.whatsmedi_provider_whatsapp_snapshot(uuid,uuid,uuid)
from public, anon, authenticated;
grant execute on function public.whatsmedi_provider_whatsapp_snapshot(uuid,uuid,uuid)
to service_role;
