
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
    completion_evidence_required,policy,active,queue_enabled,doctor_mode_enabled,
    reception_enabled,updated_at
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
    coalesce((p_profile->>'queueEnabled')::boolean,false),
    coalesce((p_profile->>'doctorModeEnabled')::boolean,false),
    coalesce((p_profile->>'receptionEnabled')::boolean,false),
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
    queue_enabled=excluded.queue_enabled,
    doctor_mode_enabled=excluded.doctor_mode_enabled,
    reception_enabled=excluded.reception_enabled,
    updated_at=now();

  result:=jsonb_build_object(
    'serviceId',p_service,
    'providerId',provider,
    'offeringKind',p_profile->>'offeringKind',
    'workflowKind',p_profile->>'workflowKind',
    'transactionMode',p_profile->>'transactionMode',
    'whatsappEntryEnabled',coalesce((p_profile->>'whatsappEntryEnabled')::boolean,true),
    'queueEnabled',coalesce((p_profile->>'queueEnabled')::boolean,false),
    'doctorModeEnabled',coalesce((p_profile->>'doctorModeEnabled')::boolean,false),
    'receptionEnabled',coalesce((p_profile->>'receptionEnabled')::boolean,false),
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

create or replace function public.whatsmedi_provider_practice_snapshot(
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
  services jsonb;
  appointments jsonb;
  queue jsonb;
  patients jsonb;
  followups jsonb;
  documents jsonb;
  staff jsonb;
  handoffs jsonb;
  value_summary jsonb;
  inbox jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  perform public.whatsmedi_supply_owner(p_account,p_actor,p_provider);

  services:=(
    select coalesce(jsonb_agg(jsonb_build_object(
      'serviceId',s.id,'name',s.name,'active',s.active,
      'capability',s.capability_code,'deliveryMode',s.delivery_mode,
      'location',s.location_code,'durationMinutes',s.duration_minutes,
      'profile',case when sp.service_id is null then null else jsonb_build_object(
        'offeringKind',sp.offering_kind,'workflowKind',sp.workflow_kind,
        'transactionMode',sp.transaction_mode,'deliveryChannels',to_jsonb(sp.delivery_channels),
        'queueEnabled',sp.queue_enabled,'doctorModeEnabled',sp.doctor_mode_enabled,
        'receptionEnabled',sp.reception_enabled,'whatsappEntryEnabled',sp.whatsapp_entry_enabled,
        'secureStepRequired',sp.secure_step_required,'regulated',sp.regulated,
        'paymentRequired',sp.payment_required,'active',sp.active
      ) end
    ) order by s.name,s.id),'[]'::jsonb)
    from public.whatsmedi_services s
    left join public.whatsmedi_provider_service_profiles sp on sp.service_id=s.id
    where s.account_id=p_account and s.provider_id=p_provider
  );

  appointments:=(
    select coalesce(jsonb_agg(jsonb_build_object(
      'appointmentId',a.id,'personId',a.person_id,'status',a.status,
      'appointmentType',a.appointment_type,'scheduledAt',a.scheduled_at,
      'requestId',r.id,'requestState',r.state,'serviceId',sl.service_id
    ) order by a.scheduled_at,a.id),'[]'::jsonb)
    from public.whatsmedi_appointments a
    left join public.whatsmedi_provider_requests r on r.appointment_id=a.id
    left join public.whatsmedi_supply_slots sl on sl.id=r.slot_id
    where a.provider_id=p_provider
      and (a.scheduled_at::date between current_date-1 and current_date+7)
  );

  queue:=(
    select coalesce(jsonb_agg(jsonb_build_object(
      'queueEntryId',q.id,'requestId',q.request_id,'appointmentId',q.appointment_id,
      'personId',q.person_id,'serviceId',q.service_id,'queueDay',q.queue_day,
      'tokenNumber',q.token_number,'state',q.state,
      'checkedInAt',q.checked_in_at,'calledAt',q.called_at,
      'startedAt',q.started_at,'completedAt',q.completed_at
    ) order by q.queue_day,q.token_number),'[]'::jsonb)
    from public.whatsmedi_provider_queue_entries q
    where q.provider_account_id=p_account and q.provider_id=p_provider
      and q.queue_day between current_date-1 and current_date+1
  );

  patients:=(
    select coalesce(jsonb_agg(jsonb_build_object(
      'personId',x.person_id,
      'lastRequestAt',x.last_request_at,
      'lastState',x.last_state,
      'requestCount',x.request_count,
      'upcomingAppointmentAt',x.upcoming_appointment_at,
      'followUpDueCount',x.followup_due_count
    ) order by x.last_request_at desc nulls last,x.person_id),'[]'::jsonb)
    from (
      select r.person_id,
             max(r.created_at) as last_request_at,
             (array_agg(r.state order by r.created_at desc))[1] as last_state,
             count(*) as request_count,
             min(a.scheduled_at) filter (where a.scheduled_at>=now() and a.status in ('scheduled','confirmed')) as upcoming_appointment_at,
             (
               select count(*)
               from public.whatsmedi_follow_ups f
               where f.person_id=r.person_id
                 and f.status='scheduled'
                 and f.scheduled_at<=now()+interval '7 days'
             ) as followup_due_count
      from public.whatsmedi_provider_requests r
      join public.whatsmedi_appointments a on a.id=r.appointment_id
      where r.provider_account_id=p_account and r.provider_id=p_provider
      group by r.person_id
    ) x
  );

  followups:=(
    select coalesce(jsonb_agg(jsonb_build_object(
      'followUpId',f.id,'personId',f.person_id,'appointmentId',f.appointment_id,
      'type',f.follow_up_type,'status',f.status,'scheduledAt',f.scheduled_at,
      'completedAt',f.completed_at
    ) order by f.scheduled_at,f.id),'[]'::jsonb)
    from public.whatsmedi_follow_ups f
    join public.whatsmedi_appointments a on a.id=f.appointment_id
    where a.provider_id=p_provider
      and f.status='scheduled'
      and f.scheduled_at<=now()+interval '14 days'
  );

  documents:=(
    select coalesce(jsonb_agg(dj order by doc_order desc),'[]'::jsonb)
    from (
      select jsonb_build_object(
        'documentId',d.id,'personId',d.person_id,'type',d.document_type,
        'title',d.title,'documentDate',d.document_date,
        'verificationStatus',d.verification_status,'extractionStatus',d.extraction_status
      ) as dj,
      coalesce(d.document_date,d.created_at) as doc_order
      from public.whatsmedi_health_documents d
      where exists(
        select 1 from public.whatsmedi_provider_requests r
        where r.provider_account_id=p_account and r.provider_id=p_provider
          and r.person_id=d.person_id
      )
      order by coalesce(d.document_date,d.created_at) desc,d.id
      limit 50
    ) docs
  );

  staff:=(
    select coalesce(jsonb_agg(jsonb_build_object(
      'userId',sr.user_id,'role',sr.role
    ) order by sr.role,sr.user_id),'[]'::jsonb)
    from public.whatsmedi_staff_roles sr
    where sr.account_id=p_account
  );

  handoffs:=(
    select coalesce(jsonb_agg(hj order by handoff_order desc),'[]'::jsonb)
    from (
      select jsonb_build_object(
        'destination',h.destination,'expiresAt',h.expires_at,
        'usedAt',h.used_at,'correlationId',h.correlation_id
      ) as hj,
      h.expires_at as handoff_order
      from public.whatsmedi_provider_handoffs h
      where h.account_id=p_account and h.actor_id=p_actor
      order by h.expires_at desc
      limit 50
    ) hs
  );

  value_summary:=(
    select jsonb_build_object(
      'eventCount',coalesce(sum(cnt),0),
      'totalAttributedValue',coalesce(sum(total_value),0),
      'currency',case
        when count(distinct currency) filter (where currency is not null)=1 then max(currency)
        else null
      end,
      'byType',coalesce(jsonb_object_agg(event_type,cnt),'{}'::jsonb)
    )
    from (
      select event_type,count(*) cnt,sum(value) total_value,max(currency) currency
      from public.whatsmedi_value_events
      where account_id=p_account and provider_id=p_provider
      group by event_type
    ) grouped
  );

  inbox:=public.whatsmedi_provider_inbox(p_account,p_actor,p_provider);

  return jsonb_build_object(
    'providerId',p_provider,
    'services',services,
    'appointments',appointments,
    'queue',queue,
    'patients',patients,
    'followUps',followups,
    'documents',documents,
    'staff',staff,
    'handoffs',handoffs,
    'valueLedger',value_summary,
    'inbox',inbox,
    'generatedAt',now()
  );
end;
$$;

revoke execute on function public.whatsmedi_provider_practice_snapshot(uuid,uuid,uuid)
from public,anon,authenticated;
grant execute on function public.whatsmedi_provider_practice_snapshot(uuid,uuid,uuid)
to service_role;

create or replace function public.whatsmedi_provider_whatsapp_command(
  p_account uuid,
  p_actor uuid,
  p_provider uuid,
  p_command text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  snap jsonb;
  cmd text:=upper(trim(coalesce(p_command,'')));
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  perform public.whatsmedi_supply_owner(p_account,p_actor,p_provider);

  if cmd in ('HOME','DASHBOARD','PRACTICE','DOCTOR MODE','DOCTOR_MODE') then
    return public.whatsmedi_provider_practice_snapshot(p_account,p_actor,p_provider);
  elsif cmd='INBOX' then
    return jsonb_build_object(
      'providerId',p_provider,
      'inbox',public.whatsmedi_provider_inbox(p_account,p_actor,p_provider)
    );
  elsif cmd='QUEUE' then
    snap:=public.whatsmedi_provider_practice_snapshot(p_account,p_actor,p_provider);
    return jsonb_build_object('providerId',p_provider,'queue',snap->'queue');
  elsif cmd='PATIENTS' then
    snap:=public.whatsmedi_provider_practice_snapshot(p_account,p_actor,p_provider);
    return jsonb_build_object('providerId',p_provider,'patients',snap->'patients');
  elsif cmd='APPOINTMENTS' then
    snap:=public.whatsmedi_provider_practice_snapshot(p_account,p_actor,p_provider);
    return jsonb_build_object('providerId',p_provider,'appointments',snap->'appointments');
  elsif cmd='FOLLOWUPS' or cmd='FOLLOW-UPS' then
    snap:=public.whatsmedi_provider_practice_snapshot(p_account,p_actor,p_provider);
    return jsonb_build_object('providerId',p_provider,'followUps',snap->'followUps');
  elsif cmd='SERVICES' or cmd='CATALOGUE' then
    snap:=public.whatsmedi_provider_practice_snapshot(p_account,p_actor,p_provider);
    return jsonb_build_object('providerId',p_provider,'services',snap->'services');
  elsif cmd='VALUE' or cmd='ANALYTICS' then
    snap:=public.whatsmedi_provider_practice_snapshot(p_account,p_actor,p_provider);
    return jsonb_build_object('providerId',p_provider,'valueLedger',snap->'valueLedger');
  elsif cmd='STAFF' then
    snap:=public.whatsmedi_provider_practice_snapshot(p_account,p_actor,p_provider);
    return jsonb_build_object('providerId',p_provider,'staff',snap->'staff');
  else
    return jsonb_build_object(
      'providerId',p_provider,
      'availableCommands',jsonb_build_array(
        'HOME','INBOX','QUEUE','PATIENTS','APPOINTMENTS','FOLLOWUPS',
        'SERVICES','ANALYTICS','STAFF'
      )
    );
  end if;
end;
$$;

revoke execute on function public.whatsmedi_provider_whatsapp_command(uuid,uuid,uuid,text)
from public,anon,authenticated;
grant execute on function public.whatsmedi_provider_whatsapp_command(uuid,uuid,uuid,text)
to service_role;
