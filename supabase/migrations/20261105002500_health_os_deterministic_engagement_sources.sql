-- Local-only, forward-only deterministic sources for engagement candidates.
--
-- These rows are never messages, recommendations, model output, or health
-- facts. They record only an explicitly confirmed, bounded future check-in
-- source that the existing candidate ledger can revalidate before it exposes
-- a transport-free delivery_pending candidate.
begin;

create table public.whatsmedi_health_deterministic_engagement_sources (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  candidate_kind text not null check(candidate_kind in (
    'DAILY_HEALTH_BRIEF','REFILL_DUE','PREVENTIVE_CARE_DUE',
    'FITNESS_PROGRESS','NEXT_BEST_ACTION'
  )),
  source_kind text not null check(source_kind in (
    'daily_brief_schedule','medication_refill_plan','preventive_care_plan',
    'fitness_checkin_plan','approved_next_action'
  )),
  -- Controlled code only. There is deliberately no free-text health advice
  -- or model response in this contract.
  source_code text not null check(source_code in (
    'daily_check_in','refill_review','preventive_review','fitness_checkin',
    'review_follow_up','review_appointment','review_report','review_reminder'
  )),
  source_authority text not null check(source_authority in (
    'user_confirmed','provider_confirmed'
  )),
  source_reference text not null check(source_reference ~ '^[A-Za-z0-9._:-]{8,200}$'),
  medication_id uuid references public.whatsmedi_health_medications(id) on delete restrict,
  consent_purpose text not null check(consent_purpose in (
    'care_coordination','medication_action'
  )),
  priority smallint not null check(priority between 1 and 100),
  due_at timestamptz not null,
  expires_at timestamptz not null check(expires_at > due_at),
  status text not null default 'active' check(status in ('active','cancelled')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users(id),
  cancellation_reason text,
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict,
  check(
    (candidate_kind='DAILY_HEALTH_BRIEF' and source_kind='daily_brief_schedule'
      and source_code='daily_check_in' and medication_id is null
      and consent_purpose='care_coordination')
    or (candidate_kind='REFILL_DUE' and source_kind='medication_refill_plan'
      and source_code='refill_review' and medication_id is not null
      and consent_purpose='medication_action')
    or (candidate_kind='PREVENTIVE_CARE_DUE' and source_kind='preventive_care_plan'
      and source_code='preventive_review' and medication_id is null
      and consent_purpose='care_coordination')
    or (candidate_kind='FITNESS_PROGRESS' and source_kind='fitness_checkin_plan'
      and source_code='fitness_checkin' and medication_id is null
      and consent_purpose='care_coordination')
    or (candidate_kind='NEXT_BEST_ACTION' and source_kind='approved_next_action'
      and source_code in ('review_follow_up','review_appointment','review_report','review_reminder')
      and medication_id is null and consent_purpose='care_coordination')
  ),
  check(
    (status='active' and cancelled_at is null and cancelled_by is null and cancellation_reason is null)
    or (status='cancelled' and cancelled_at is not null and cancelled_by is not null and cancellation_reason is not null)
  ),
  unique(account_id,person_id,candidate_kind,source_code,due_at)
);

create table public.whatsmedi_health_deterministic_engagement_source_commands (
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  command_key text not null check(length(command_key) between 8 and 200),
  actor_id uuid not null references auth.users(id),
  operation text not null check(operation in (
    'health_engagement_source.create','health_engagement_source.cancel'
  )),
  payload_sha256 text not null check(payload_sha256 ~ '^[a-f0-9]{64}$'),
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key(account_id,person_id,command_key),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict
);

create index whatsmedi_health_deterministic_engagement_sources_owner_idx
  on public.whatsmedi_health_deterministic_engagement_sources(
    account_id,person_id,status,due_at,expires_at,candidate_kind
  );

alter table public.whatsmedi_health_deterministic_engagement_sources enable row level security;
alter table public.whatsmedi_health_deterministic_engagement_source_commands enable row level security;
revoke all on public.whatsmedi_health_deterministic_engagement_sources,
  public.whatsmedi_health_deterministic_engagement_source_commands
from public,anon,authenticated,service_role;

create function public.whatsmedi_health_deterministic_engagement_source_apply(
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
  v_prior public.whatsmedi_health_deterministic_engagement_source_commands%rowtype;
  v_source public.whatsmedi_health_deterministic_engagement_sources%rowtype;
  v_kind text;
  v_source_kind text;
  v_source_code text;
  v_source_authority text;
  v_source_reference text;
  v_medication uuid;
  v_purpose text;
  v_priority smallint;
  v_due_at timestamptz;
  v_expires_at timestamptz;
  v_reason text;
  v_result jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  if p_key is null or length(p_key) not between 8 and 200
    or p_operation not in ('create','cancel')
    or jsonb_typeof(p_payload)<>'object'
    or p_payload_sha256 is null or p_payload_sha256 !~ '^[a-f0-9]{64}$'
    or coalesce(p_payload->>'personId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Invalid deterministic engagement source command' using errcode='22023';
  end if;
  v_person:=(p_payload->>'personId')::uuid;
  perform public.whatsmedi_health_os_guard(p_account,p_actor,v_person,'care_coordination',true);
  perform pg_advisory_xact_lock(hashtextextended(
    'deterministic-engagement-source:'||p_account::text||':'||v_person::text||':'||p_key,0
  ));
  select * into v_prior
  from public.whatsmedi_health_deterministic_engagement_source_commands
  where account_id=p_account and person_id=v_person and command_key=p_key;
  if found then
    if v_prior.actor_id<>p_actor
      or v_prior.operation<>('health_engagement_source.'||p_operation)
      or v_prior.payload_sha256<>p_payload_sha256 then
      raise exception 'Deterministic engagement source idempotency conflict' using errcode='23505';
    end if;
    return v_prior.result||jsonb_build_object('replayed',true);
  end if;

  if p_operation='create' then
    v_kind:=p_payload->>'candidateKind';
    v_source_kind:=p_payload->>'sourceKind';
    v_source_code:=p_payload->>'sourceCode';
    v_source_authority:=p_payload->>'sourceAuthority';
    v_source_reference:=p_payload->>'sourceReference';
    if v_kind not in ('DAILY_HEALTH_BRIEF','REFILL_DUE','PREVENTIVE_CARE_DUE','FITNESS_PROGRESS','NEXT_BEST_ACTION')
      or v_source_kind not in ('daily_brief_schedule','medication_refill_plan','preventive_care_plan','fitness_checkin_plan','approved_next_action')
      or v_source_code not in ('daily_check_in','refill_review','preventive_review','fitness_checkin','review_follow_up','review_appointment','review_report','review_reminder')
      or v_source_authority not in ('user_confirmed','provider_confirmed')
      or v_source_reference !~ '^[A-Za-z0-9._:-]{8,200}$'
      or coalesce(p_payload->>'dueAt','') !~ '^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$'
      or coalesce(p_payload->>'expiresAt','') !~ '^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$'
      or coalesce(p_payload->>'priority','') !~ '^(?:[1-9]|[1-9][0-9]|100)$' then
      raise exception 'Invalid deterministic engagement source' using errcode='22023';
    end if;
    v_due_at:=(p_payload->>'dueAt')::timestamptz;
    v_expires_at:=(p_payload->>'expiresAt')::timestamptz;
    v_priority:=(p_payload->>'priority')::smallint;
    if v_expires_at<=v_due_at then
      raise exception 'Source expiry must follow due time' using errcode='22023';
    end if;
    if v_kind='REFILL_DUE' then
      if coalesce(p_payload->>'medicationId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'Verified medication identifier required for refill review' using errcode='22023';
      end if;
      v_medication:=(p_payload->>'medicationId')::uuid;
      v_purpose:='medication_action';
      if not exists(
        select 1 from public.whatsmedi_health_medications m
        where m.id=v_medication and m.account_id=p_account and m.person_id=v_person
          and m.status='active' and m.verification_status='verified' and m.source<>'ai_suggested'
        for share
      ) then
        raise exception 'Verified non-AI active medication required' using errcode='42501';
      end if;
    else
      if p_payload ? 'medicationId' and p_payload->>'medicationId' is not null then
        raise exception 'Medication reference is not permitted for this source' using errcode='22023';
      end if;
      v_medication:=null;
      v_purpose:='care_coordination';
    end if;
    if not (
      (v_kind='DAILY_HEALTH_BRIEF' and v_source_kind='daily_brief_schedule' and v_source_code='daily_check_in')
      or (v_kind='REFILL_DUE' and v_source_kind='medication_refill_plan' and v_source_code='refill_review')
      or (v_kind='PREVENTIVE_CARE_DUE' and v_source_kind='preventive_care_plan' and v_source_code='preventive_review')
      or (v_kind='FITNESS_PROGRESS' and v_source_kind='fitness_checkin_plan' and v_source_code='fitness_checkin')
      or (v_kind='NEXT_BEST_ACTION' and v_source_kind='approved_next_action'
        and v_source_code in ('review_follow_up','review_appointment','review_report','review_reminder'))
    ) then
      raise exception 'Candidate/source provenance mismatch' using errcode='22023';
    end if;
    if not exists(
      select 1 from public.whatsmedi_person_authorizations a
      where a.account_id=p_account and a.person_id=v_person
        and a.actor_type='patient' and a.actor_id=v_person::text
        and a.relationship='self' and a.purpose=v_purpose and a.status='active'
        and a.granted_at<=now() and (a.expires_at is null or a.expires_at>now())
      for share
    ) then
      raise exception 'Active self source consent required' using errcode='42501';
    end if;
    insert into public.whatsmedi_health_deterministic_engagement_sources(
      account_id,person_id,candidate_kind,source_kind,source_code,source_authority,
      source_reference,medication_id,consent_purpose,priority,due_at,expires_at,created_by
    ) values(
      p_account,v_person,v_kind,v_source_kind,v_source_code,v_source_authority,
      v_source_reference,v_medication,v_purpose,v_priority,v_due_at,v_expires_at,p_actor
    ) returning * into v_source;
  else
    if coalesce(p_payload->>'sourceId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or nullif(trim(p_payload->>'reason'),'') is null or length(p_payload->>'reason')>1000 then
      raise exception 'Source identifier and cancellation reason required' using errcode='22023';
    end if;
    select * into v_source
    from public.whatsmedi_health_deterministic_engagement_sources
    where id=(p_payload->>'sourceId')::uuid and account_id=p_account and person_id=v_person
      and status='active'
    for update;
    if v_source.id is null then
      raise exception 'Active deterministic engagement source unavailable' using errcode='42501';
    end if;
    v_reason:=trim(p_payload->>'reason');
    update public.whatsmedi_health_deterministic_engagement_sources
    set status='cancelled',cancelled_at=now(),cancelled_by=p_actor,cancellation_reason=v_reason
    where id=v_source.id
    returning * into v_source;
  end if;

  v_result:=jsonb_build_object(
    'sourceId',v_source.id,'personId',v_person,'candidateKind',v_source.candidate_kind,
    'sourceKind',v_source.source_kind,'sourceCode',v_source.source_code,
    'consentPurpose',v_source.consent_purpose,'priority',v_source.priority,
    'dueAt',v_source.due_at,'expiresAt',v_source.expires_at,'status',v_source.status,
    'replayed',false
  );
  insert into public.whatsmedi_health_deterministic_engagement_source_commands(
    account_id,person_id,command_key,actor_id,operation,payload_sha256,result
  ) values(
    p_account,v_person,p_key,p_actor,'health_engagement_source.'||p_operation,p_payload_sha256,v_result
  );
  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(
    p_account,p_key,'health_engagement_source.'||p_operation,
    jsonb_build_object('personId',v_person,'sourceId',v_source.id,
      'candidateKind',v_source.candidate_kind,'sourceKind',v_source.source_kind,
      'sourceCode',v_source.source_code,'status',v_source.status)
  );
  return v_result;
end $$;

revoke all on function public.whatsmedi_health_deterministic_engagement_source_apply(uuid,uuid,text,text,jsonb,text)
from public,anon,authenticated;
grant execute on function public.whatsmedi_health_deterministic_engagement_source_apply(uuid,uuid,text,text,jsonb,text)
to service_role;

notify pgrst,'reload schema';
commit;
