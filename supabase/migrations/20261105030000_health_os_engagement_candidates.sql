-- Local-only, forward-only Health OS engagement candidate ledger.
--
-- This is deliberately a server-side candidate/outbox boundary. It does not
-- identify a channel recipient, call a transport, or claim delivery. A kind is
-- admitted only when its existing factual source and subject self-consent can
-- be rechecked transactionally.
begin;

create table public.whatsmedi_health_engagement_candidates (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  candidate_key text not null check(length(candidate_key) between 8 and 240),
  kind text not null check(kind in (
    'DAILY_HEALTH_BRIEF','MEDICATION_DUE','REFILL_DUE','APPOINTMENT_DUE',
    'REPORT_AVAILABLE','PROVIDER_RESPONSE','FOLLOW_UP_DUE',
    'PREVENTIVE_CARE_DUE','FITNESS_PROGRESS','REQUEST_STATUS','NEXT_BEST_ACTION'
  )),
  source_type text not null check(source_type in (
    'follow_up','health_document','appointment','medication_reminder','provider_request'
  )),
  source_id uuid not null,
  consent_purpose text not null check(consent_purpose in (
    'care_coordination','appointment_booking','follow_up','medication_action'
  )),
  priority smallint not null check(priority between 1 and 100),
  scheduled_at timestamptz not null,
  expires_at timestamptz not null check(expires_at > scheduled_at),
  delivery_status text not null default 'delivery_pending' check(delivery_status in (
    'delivery_pending','suppressed','snoozed','expired','cancelled'
  )),
  snoozed_until timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict,
  unique(account_id,person_id,candidate_key),
  check(
    (delivery_status='snoozed' and snoozed_until is not null)
    or (delivery_status<>'snoozed')
  )
);

create table public.whatsmedi_health_engagement_commands (
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  command_key text not null check(length(command_key) between 8 and 200),
  actor_id uuid not null references auth.users(id),
  operation text not null check(operation in (
    'health_engagement.materialize','health_engagement.suppress',
    'health_engagement.snooze','health_engagement.release_snooze'
  )),
  payload_sha256 text not null check(payload_sha256 ~ '^[a-f0-9]{64}$'),
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key(account_id,person_id,command_key),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict
);

create index whatsmedi_health_engagement_candidates_owner_idx
  on public.whatsmedi_health_engagement_candidates(
    account_id,person_id,delivery_status,scheduled_at,expires_at
  );

alter table public.whatsmedi_health_engagement_candidates enable row level security;
alter table public.whatsmedi_health_engagement_commands enable row level security;
revoke all on public.whatsmedi_health_engagement_candidates,
  public.whatsmedi_health_engagement_commands
from public,anon,authenticated,service_role;

create function public.whatsmedi_health_engagement_set_updated_at()
returns trigger
language plpgsql
set search_path=pg_catalog,pg_temp
as $$
begin
  new.updated_at:=now();
  return new;
end $$;

create trigger whatsmedi_health_engagement_candidates_updated_at
before update on public.whatsmedi_health_engagement_candidates
for each row execute function public.whatsmedi_health_engagement_set_updated_at();

create function public.whatsmedi_health_engagement_apply(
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
      or p_payload->>'kind' not in ('FOLLOW_UP_DUE','REPORT_AVAILABLE','APPOINTMENT_DUE','MEDICATION_DUE','REQUEST_STATUS')
      or p_payload->>'sourceType' not in ('follow_up','health_document','appointment','medication_reminder','provider_request') then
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
      -- A pending request is a factual, seeker-owned status only after the
      -- durable provider request exists. It is not a provider response and it
      -- disappears on any state transition or reservation expiry.
      select r.created_at,r.reservation_expires_at into v_scheduled_at,v_expires_at
      from public.whatsmedi_provider_requests r
      where r.id=v_source_id and r.account_id=p_account and r.person_id=v_person
        and r.state='reserved' and r.reservation_expires_at>now()
      for share;
      v_purpose:='appointment_booking';
      v_priority:=75;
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
    -- A stored candidate is not standing permission. Every later lifecycle
    -- operation rechecks the exact self-consent purpose before changing an
    -- outbound-ready state.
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

create function public.whatsmedi_health_engagement_snapshot(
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
      -- Consent alone is not enough to surface an outbound-ready candidate.
      -- Recheck the exact authoritative source on every read so cancellation,
      -- completion, rejection, or supersession takes effect without waiting
      -- for a cleanup worker.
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
      )
  ),'[]'::jsonb);
end $$;

revoke all on function public.whatsmedi_health_engagement_set_updated_at(),
  public.whatsmedi_health_engagement_apply(uuid,uuid,text,text,jsonb,text),
  public.whatsmedi_health_engagement_snapshot(uuid,uuid,uuid)
from public,anon,authenticated;
grant execute on function public.whatsmedi_health_engagement_apply(uuid,uuid,text,text,jsonb,text),
  public.whatsmedi_health_engagement_snapshot(uuid,uuid,uuid)
to service_role;

notify pgrst,'reload schema';
commit;
