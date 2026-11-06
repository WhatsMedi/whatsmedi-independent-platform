-- Local-only, forward-only provider-response admission for Health OS engagement.
--
-- A provider response becomes a seeker-facing engagement source only after
-- the existing Gate 5 provider-request action has atomically persisted its
-- command, request version, and immutable Health OS event. This migration
-- deliberately does not replace or broaden any Gate 5 action function.
begin;

create table public.whatsmedi_provider_response_admissions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  request_id uuid not null references public.whatsmedi_provider_requests(id),
  provider_account_id uuid not null references public.accounts(id),
  provider_id uuid not null references public.whatsmedi_providers(id),
  provider_actor_id uuid not null references auth.users(id),
  request_version integer not null check(request_version > 0),
  provider_action text not null check(provider_action in (
    'ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'
  )),
  provider_state text not null check(provider_state in (
    'reserved','accepted','rejected','cancelled','failed','completed'
  )),
  event_id uuid not null unique references public.whatsmedi_health_events(id),
  command_key text not null check(length(command_key) between 8 and 200),
  correlation_id text not null check(length(trim(correlation_id)) > 0),
  occurred_at timestamptz not null,
  admitted_at timestamptz not null default now(),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict,
  unique(request_id,request_version),
  unique(provider_account_id,command_key)
);

create index whatsmedi_provider_response_admissions_seeker_current_idx
  on public.whatsmedi_provider_response_admissions(
    account_id,person_id,request_id,request_version,occurred_at desc
  );

alter table public.whatsmedi_provider_response_admissions enable row level security;
revoke all on table public.whatsmedi_provider_response_admissions
  from public,anon,authenticated,service_role;
grant select on table public.whatsmedi_provider_response_admissions to service_role;

create function public.whatsmedi_provider_response_admission_immutable()
returns trigger
language plpgsql
set search_path=pg_catalog,pg_temp
as $$
begin
  raise exception 'Provider response admissions are immutable' using errcode='55000';
end $$;

create trigger whatsmedi_provider_response_admissions_immutable
before update or delete on public.whatsmedi_provider_response_admissions
for each row execute function public.whatsmedi_provider_response_admission_immutable();

-- The command is inserted at the very end of whatsmedi_provider_request_action.
-- This trigger therefore has the exact committed request state and immutable
-- provider event in the same transaction, without copying/replacing Gate 5.
create function public.whatsmedi_admit_provider_response_from_command()
returns trigger
language plpgsql
security definer
set search_path=pg_catalog,public,pg_temp
as $$
declare
  v_request public.whatsmedi_provider_requests%rowtype;
  v_event public.whatsmedi_health_events%rowtype;
  v_request_id uuid;
  v_event_id uuid;
  v_action text;
  v_state text;
  v_version integer;
  v_correlation text;
begin
  if new.operation is distinct from 'provider.request_action' then
    return new;
  end if;

  if jsonb_typeof(new.payload) is distinct from 'object'
     or jsonb_typeof(new.result) is distinct from 'object'
     or coalesce(new.payload->>'requestId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or coalesce(new.result->>'eventId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or coalesce(new.payload->>'action','') not in (
       'ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'
     )
     or coalesce(new.result->>'state','') not in (
       'reserved','accepted','rejected','cancelled','failed','completed'
     )
     or coalesce(new.payload->>'version','') !~ '^[1-9][0-9]*$'
     or coalesce(new.result->>'version','') !~ '^[1-9][0-9]*$'
     or nullif(trim(new.result->>'correlationId'),'') is null
     or new.result->>'requestId' is distinct from new.payload->>'requestId'
     or new.result->>'action' is distinct from new.payload->>'action'
     or new.result->>'actorId' is distinct from new.actor_id::text then
    raise exception 'Invalid provider response admission command' using errcode='42501';
  end if;

  v_request_id := (new.payload->>'requestId')::uuid;
  v_event_id := (new.result->>'eventId')::uuid;
  v_action := new.payload->>'action';
  v_state := new.result->>'state';
  v_version := (new.result->>'version')::integer;
  v_correlation := new.result->>'correlationId';

  -- The exact current request tuple must agree with both immutable records.
  select * into strict v_request
    from public.whatsmedi_provider_requests
   where id=v_request_id
   for share;
  if v_request.provider_account_id is distinct from new.account_id
     or v_request.version is distinct from v_version
     or v_request.state is distinct from v_state then
    raise exception 'Provider response request/version mismatch' using errcode='42501';
  end if;

  if (v_action='ACCEPT' and v_state<>'accepted')
     or (v_action='REJECT' and v_state<>'rejected')
     or (v_action='COMPLETE' and v_state<>'completed')
     or (v_action='REQUEST_CLARIFICATION' and v_state<>'reserved')
     or (v_action='UPDATE_STATUS' and (
       v_state not in ('cancelled','failed')
       or new.payload->'payload'->>'status' is distinct from v_state
     )) then
    raise exception 'Provider response action/state mismatch' using errcode='42501';
  end if;

  select * into strict v_event
    from public.whatsmedi_health_events
   where id=v_event_id
     and account_id=v_request.account_id
     and person_id=v_request.person_id
     and event_type='provider_operational_state'
     and source='provider_entered'
     and source_reference=v_request.id::text
     and verification_status='verified'
     and recorded_by=new.actor_id
   for share;
  if v_event.metadata->>'gate' is distinct from '5'
     or v_event.metadata->>'requestId' is distinct from v_request.id::text
     or v_event.metadata->>'executionId' is distinct from v_request.id::text
     or v_event.metadata->>'providerId' is distinct from v_request.provider_id::text
     or v_event.metadata->>'providerActor' is distinct from new.actor_id::text
     or v_event.metadata->>'providerAction' is distinct from v_action
     or v_event.metadata->>'providerState' is distinct from v_state
     or v_event.metadata->>'version' is distinct from v_version::text
     or v_event.metadata->>'correlationId' is distinct from v_correlation
     or v_event.metadata->>'evidenceReference' is distinct from new.payload->>'evidenceReference'
     or v_event.metadata->>'fulfilmentIndependentlyVerified' is distinct from 'false' then
    raise exception 'Provider response event provenance mismatch' using errcode='42501';
  end if;

  insert into public.whatsmedi_provider_response_admissions(
    account_id,person_id,request_id,provider_account_id,provider_id,
    provider_actor_id,request_version,provider_action,provider_state,
    event_id,command_key,correlation_id,occurred_at
  ) values (
    v_request.account_id,v_request.person_id,v_request.id,new.account_id,v_request.provider_id,
    new.actor_id,v_version,v_action,v_state,v_event.id,new.command_key,v_correlation,v_event.occurred_at
  );
  return new;
end $$;

create trigger whatsmedi_provider_response_admit_from_command
after insert on public.whatsmedi_operational_commands
for each row execute function public.whatsmedi_admit_provider_response_from_command();

-- Expand only the existing deterministic engagement source vocabulary. Existing
-- candidates remain valid; no browser role gains table or RPC access.
alter table public.whatsmedi_health_engagement_candidates
  drop constraint if exists whatsmedi_health_engagement_candidates_source_type_check;
alter table public.whatsmedi_health_engagement_candidates
  add constraint whatsmedi_health_engagement_candidates_source_type_check
  check(source_type in (
    'follow_up','health_document','appointment','medication_reminder',
    'provider_request','provider_response'
  ));

create or replace function public.whatsmedi_health_engagement_apply(
  p_account uuid,
  p_actor uuid,
  p_key text,
  p_operation text,
  p_payload jsonb,
  p_payload_sha256 text
)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,pg_temp
as $$
declare
  v_person uuid;
  v_prior public.whatsmedi_health_engagement_commands%rowtype;
  v_candidate public.whatsmedi_health_engagement_candidates%rowtype;
  v_source_id uuid;
  v_kind text;
  v_source_type text;
  v_purpose text;
  v_scheduled_at timestamptz;
  v_expires_at timestamptz;
  v_key text;
  v_priority smallint;
  v_snoozed_until timestamptz;
  v_result jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  if p_key is null or length(p_key) not between 8 and 200
    or p_operation not in ('materialize','suppress','snooze','release_snooze')
    or jsonb_typeof(p_payload) <> 'object'
    or p_payload_sha256 is null or p_payload_sha256 !~ '^[a-f0-9]{64}$'
    or coalesce(p_payload->>'personId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Invalid Health engagement command' using errcode='22023';
  end if;
  v_person:=(p_payload->>'personId')::uuid;
  perform public.whatsmedi_health_os_guard(p_account,p_actor,v_person,'care_coordination',true);
  perform pg_advisory_xact_lock(hashtextextended(
    'health-engagement:'||p_account::text||':'||v_person::text||':'||p_key,0
  ));

  select * into v_prior
  from public.whatsmedi_health_engagement_commands
  where account_id=p_account and person_id=v_person and command_key=p_key;
  if found then
    if v_prior.actor_id<>p_actor
      or v_prior.operation<>('health_engagement.'||p_operation)
      or v_prior.payload_sha256<>p_payload_sha256 then
      raise exception 'Health engagement idempotency key conflict' using errcode='23505';
    end if;
    return v_prior.result||jsonb_build_object('replayed',true);
  end if;

  if p_operation='materialize' then
    if coalesce(p_payload->>'sourceId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or p_payload->>'kind' not in (
        'FOLLOW_UP_DUE','REPORT_AVAILABLE','APPOINTMENT_DUE','MEDICATION_DUE',
        'REQUEST_STATUS','PROVIDER_RESPONSE'
      )
      or p_payload->>'sourceType' not in (
        'follow_up','health_document','appointment','medication_reminder',
        'provider_request','provider_response'
      ) then
      raise exception 'Unsupported factual engagement candidate' using errcode='22023';
    end if;
    v_source_id:=(p_payload->>'sourceId')::uuid;
    v_kind:=p_payload->>'kind';
    v_source_type:=p_payload->>'sourceType';
    if v_kind='FOLLOW_UP_DUE' and v_source_type='follow_up' then
      select scheduled_at into v_scheduled_at
      from public.whatsmedi_follow_ups
      where id=v_source_id and account_id=p_account and person_id=v_person
        and status='scheduled' and scheduled_at<=now()
      for share;
      v_purpose:='follow_up';
      v_priority:=70;
    elsif v_kind='REPORT_AVAILABLE' and v_source_type='health_document' then
      select recorded_at into v_scheduled_at
      from public.whatsmedi_health_documents
      where id=v_source_id and account_id=p_account and person_id=v_person
        and extraction_status='completed'
        and verification_status not in ('rejected','superseded')
        and source<>'ai_suggested'
      for share;
      v_purpose:='care_coordination';
      v_priority:=60;
    elsif v_kind='APPOINTMENT_DUE' and v_source_type='appointment' then
      select scheduled_at into v_scheduled_at
      from public.whatsmedi_appointments
      where id=v_source_id and account_id=p_account and person_id=v_person
        and status in ('scheduled','confirmed') and scheduled_at<=now()
      for share;
      v_purpose:='appointment_booking';
      v_priority:=80;
    elsif v_kind='MEDICATION_DUE' and v_source_type='medication_reminder' then
      select o.due_at into v_scheduled_at
      from public.whatsmedi_medication_reminder_occurrences o
      join public.whatsmedi_medication_reminder_rules r
        on r.id=o.rule_id and r.account_id=o.account_id and r.person_id=o.person_id
      join public.whatsmedi_health_medications m
        on m.id=r.medication_id and m.account_id=o.account_id and m.person_id=o.person_id
      where o.id=v_source_id and o.account_id=p_account and o.person_id=v_person
        and o.status='delivery_pending' and o.due_at<=now()
        and r.status='active'
        and m.status='active' and m.verification_status='verified' and m.source<>'ai_suggested'
      for share;
      v_purpose:='medication_action';
      v_priority:=90;
    elsif v_kind='REQUEST_STATUS' and v_source_type='provider_request' then
      select r.created_at,r.reservation_expires_at into v_scheduled_at,v_expires_at
      from public.whatsmedi_provider_requests r
      where r.id=v_source_id and r.account_id=p_account and r.person_id=v_person
        and r.state='reserved' and r.reservation_expires_at>now()
      for share;
      v_purpose:='appointment_booking';
      v_priority:=75;
    elsif v_kind='PROVIDER_RESPONSE' and v_source_type='provider_response' then
      -- The response must be the latest durable, Gate-5-admitted version of
      -- this request. Historical/forged/stale entries are not an engagement source.
      select a.occurred_at into v_scheduled_at
      from public.whatsmedi_provider_response_admissions a
      join public.whatsmedi_provider_requests r
        on r.id=a.request_id
       and r.account_id=a.account_id
       and r.person_id=a.person_id
       and r.provider_account_id=a.provider_account_id
       and r.provider_id=a.provider_id
      where a.id=v_source_id and a.account_id=p_account and a.person_id=v_person
        and r.version=a.request_version and r.state=a.provider_state
      for share of a,r;
      v_purpose:='appointment_booking';
      v_priority:=85;
    else
      raise exception 'Engagement candidate/source mismatch' using errcode='22023';
    end if;
    if v_scheduled_at is null then
      raise exception 'Authoritative candidate source unavailable' using errcode='42501';
    end if;
    if not exists(
      select 1 from public.whatsmedi_person_authorizations
      where account_id=p_account and person_id=v_person
        and actor_type='patient' and actor_id=v_person::text
        and purpose=v_purpose and status='active' and granted_at<=now()
        and (expires_at is null or expires_at>now())
    ) then
      raise exception 'Active self engagement consent required' using errcode='42501';
    end if;
    if v_kind<>'REQUEST_STATUS' then
      v_expires_at:=v_scheduled_at+
        case when v_kind='MEDICATION_DUE' then interval '1 day' else interval '7 days' end;
    end if;
    if v_expires_at<=now() then
      raise exception 'Candidate source has expired' using errcode='42501';
    end if;
    v_key:=lower(v_kind)||':'||v_source_type||':'||v_source_id::text||':'||
      to_char(v_scheduled_at at time zone 'UTC','YYYYMMDDHH24MISS');
    select * into v_candidate
    from public.whatsmedi_health_engagement_candidates
    where account_id=p_account and person_id=v_person and candidate_key=v_key
    for update;
    if v_candidate.id is null then
      insert into public.whatsmedi_health_engagement_candidates(
        account_id,person_id,candidate_key,kind,source_type,source_id,
        consent_purpose,priority,scheduled_at,expires_at,created_by
      ) values(
        p_account,v_person,v_key,v_kind,v_source_type,v_source_id,
        v_purpose,v_priority,v_scheduled_at,v_expires_at,p_actor
      ) returning * into v_candidate;
    end if;
  else
    if coalesce(p_payload->>'candidateId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Candidate identifier required' using errcode='22023';
    end if;
    select * into v_candidate
    from public.whatsmedi_health_engagement_candidates
    where id=(p_payload->>'candidateId')::uuid
      and account_id=p_account and person_id=v_person
    for update;
    if v_candidate.id is null then
      raise exception 'Candidate outside account/person' using errcode='42501';
    end if;
    if not exists(
      select 1 from public.whatsmedi_person_authorizations
      where account_id=p_account and person_id=v_person
        and actor_type='patient' and actor_id=v_person::text
        and purpose=v_candidate.consent_purpose and status='active'
        and granted_at<=now() and (expires_at is null or expires_at>now())
    ) then
      raise exception 'Active self engagement consent required' using errcode='42501';
    end if;
    if p_operation='suppress' then
      update public.whatsmedi_health_engagement_candidates
      set delivery_status='suppressed',snoozed_until=null
      where id=v_candidate.id returning * into v_candidate;
    elsif p_operation='snooze' then
      if coalesce(p_payload->>'until','') !~ '^[0-9]{4}-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]([.][0-9]+)?(Z|[+-][0-9][0-9]:[0-9][0-9])$' then
        raise exception 'Valid snooze time required' using errcode='22023';
      end if;
      v_snoozed_until:=(p_payload->>'until')::timestamptz;
      if v_snoozed_until<=now() or v_snoozed_until>=v_candidate.expires_at then
        raise exception 'Snooze must be before candidate expiry' using errcode='22023';
      end if;
      update public.whatsmedi_health_engagement_candidates
      set delivery_status='snoozed',snoozed_until=v_snoozed_until
      where id=v_candidate.id returning * into v_candidate;
    else
      if v_candidate.delivery_status<>'snoozed'
        or v_candidate.snoozed_until is null or v_candidate.snoozed_until>now()
        or v_candidate.expires_at<=now() then
        raise exception 'Eligible snoozed candidate required' using errcode='42501';
      end if;
      update public.whatsmedi_health_engagement_candidates
      set delivery_status='delivery_pending',snoozed_until=null
      where id=v_candidate.id returning * into v_candidate;
    end if;
  end if;

  v_result:=jsonb_build_object(
    'candidateId',v_candidate.id,'personId',v_person,'kind',v_candidate.kind,
    'sourceType',v_candidate.source_type,'sourceId',v_candidate.source_id,
    'consentPurpose',v_candidate.consent_purpose,'priority',v_candidate.priority,
    'scheduledAt',v_candidate.scheduled_at,'expiresAt',v_candidate.expires_at,
    'deliveryStatus',case when v_candidate.expires_at<=now()
      and v_candidate.delivery_status='delivery_pending' then 'expired'
      else v_candidate.delivery_status end,
    'replayed',false
  );
  insert into public.whatsmedi_health_engagement_commands(
    account_id,person_id,command_key,actor_id,operation,payload_sha256,result
  ) values(
    p_account,v_person,p_key,p_actor,'health_engagement.'||p_operation,p_payload_sha256,v_result
  );
  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(
    p_account,p_key,'health_engagement.'||p_operation,
    jsonb_build_object(
      'personId',v_person,'candidateId',v_candidate.id,'kind',v_candidate.kind,
      'sourceType',v_candidate.source_type,'sourceId',v_candidate.source_id,
      'deliveryStatus',v_candidate.delivery_status
    )
  );
  return v_result;
end $$;

create or replace function public.whatsmedi_health_engagement_snapshot(
  p_account uuid,
  p_actor uuid,
  p_person uuid
)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,pg_temp
as $$
begin
  perform public.whatsmedi_health_os_guard(p_account,p_actor,p_person,'care_coordination',false);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'candidateId',c.id,'kind',c.kind,'sourceType',c.source_type,'sourceId',c.source_id,
      'consentPurpose',c.consent_purpose,'priority',c.priority,
      'scheduledAt',c.scheduled_at,'expiresAt',c.expires_at,
      'deliveryStatus',case when c.expires_at<=now() and c.delivery_status='delivery_pending'
        then 'expired' else c.delivery_status end,
      'snoozedUntil',c.snoozed_until
    ) order by c.priority desc,c.scheduled_at,c.id)
    from public.whatsmedi_health_engagement_candidates c
    where c.account_id=p_account and c.person_id=p_person
      and exists(
        select 1 from public.whatsmedi_person_authorizations a
        where a.account_id=c.account_id and a.person_id=c.person_id
          and a.actor_type='patient' and a.actor_id=c.person_id::text
          and a.purpose=c.consent_purpose and a.status='active'
          and a.granted_at<=now() and (a.expires_at is null or a.expires_at>now())
      )
      and (
        (c.kind='FOLLOW_UP_DUE' and c.source_type='follow_up' and exists(
          select 1 from public.whatsmedi_follow_ups f
          where f.id=c.source_id and f.account_id=c.account_id
            and f.person_id=c.person_id and f.status='scheduled'
            and f.scheduled_at<=now()
        ))
        or (c.kind='REPORT_AVAILABLE' and c.source_type='health_document' and exists(
          select 1 from public.whatsmedi_health_documents d
          where d.id=c.source_id and d.account_id=c.account_id
            and d.person_id=c.person_id and d.extraction_status='completed'
            and d.verification_status not in ('rejected','superseded')
            and d.source<>'ai_suggested'
        ))
        or (c.kind='APPOINTMENT_DUE' and c.source_type='appointment' and exists(
          select 1 from public.whatsmedi_appointments a
          where a.id=c.source_id and a.account_id=c.account_id
            and a.person_id=c.person_id and a.status in ('scheduled','confirmed')
            and a.scheduled_at<=now()
        ))
        or (c.kind='MEDICATION_DUE' and c.source_type='medication_reminder' and exists(
          select 1
          from public.whatsmedi_medication_reminder_occurrences o
          join public.whatsmedi_medication_reminder_rules r
            on r.id=o.rule_id and r.account_id=o.account_id and r.person_id=o.person_id
          join public.whatsmedi_health_medications m
            on m.id=r.medication_id and m.account_id=o.account_id and m.person_id=o.person_id
          where o.id=c.source_id and o.account_id=c.account_id and o.person_id=c.person_id
            and o.status='delivery_pending' and o.due_at<=now()
            and r.status='active'
            and m.status='active' and m.verification_status='verified' and m.source<>'ai_suggested'
        ))
        or (c.kind='REQUEST_STATUS' and c.source_type='provider_request' and exists(
          select 1 from public.whatsmedi_provider_requests r
          where r.id=c.source_id and r.account_id=c.account_id and r.person_id=c.person_id
            and r.state='reserved' and r.reservation_expires_at>now()
            and r.created_at=c.scheduled_at and r.reservation_expires_at=c.expires_at
        ))
        or (c.kind='PROVIDER_RESPONSE' and c.source_type='provider_response' and exists(
          select 1
          from public.whatsmedi_provider_response_admissions a
          join public.whatsmedi_provider_requests r
            on r.id=a.request_id
           and r.account_id=a.account_id
           and r.person_id=a.person_id
           and r.provider_account_id=a.provider_account_id
           and r.provider_id=a.provider_id
          where a.id=c.source_id and a.account_id=c.account_id and a.person_id=c.person_id
            and a.occurred_at=c.scheduled_at
            and r.version=a.request_version and r.state=a.provider_state
        ))
      )
  ),'[]'::jsonb);
end $$;

revoke all on function public.whatsmedi_provider_response_admission_immutable(),
  public.whatsmedi_admit_provider_response_from_command()
from public,anon,authenticated,service_role;
revoke all on function public.whatsmedi_health_engagement_apply(uuid,uuid,text,text,jsonb,text),
  public.whatsmedi_health_engagement_snapshot(uuid,uuid,uuid)
from public,anon,authenticated;
grant execute on function public.whatsmedi_health_engagement_apply(uuid,uuid,text,text,jsonb,text),
  public.whatsmedi_health_engagement_snapshot(uuid,uuid,uuid)
to service_role;

notify pgrst,'reload schema';
commit;
