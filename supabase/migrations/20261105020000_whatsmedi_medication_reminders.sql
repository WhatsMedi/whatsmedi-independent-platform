-- Forward-only, local-only deterministic medication reminder authority.
--
-- A rule can reference only an existing verified, non-AI Health OS medication.
-- It never writes medication name, dose, timing, route, or prescription state;
-- it materializes only an auditable delivery_pending occurrence for a future
-- channel adapter to evaluate independently.
begin;

create table public.whatsmedi_medication_reminder_rules (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  medication_id uuid not null references public.whatsmedi_health_medications(id) on delete restrict,
  schedule_source text not null check(schedule_source in (
    'user_confirmed','provider_confirmed','document_verified'
  )),
  schedule_reference text not null check(length(trim(schedule_reference)) between 8 and 240),
  local_time time not null,
  timezone text not null check(length(timezone) between 1 and 128),
  start_date date not null,
  end_date date,
  status text not null default 'active' check(status in ('active','paused','cancelled')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  paused_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users(id),
  cancellation_reason text,
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id) on delete restrict,
  check(end_date is null or end_date >= start_date),
  check(
    (status='active' and paused_at is null and cancelled_at is null and cancelled_by is null and cancellation_reason is null)
    or (status='paused' and paused_at is not null and cancelled_at is null and cancelled_by is null and cancellation_reason is null)
    or (status='cancelled' and cancelled_at is not null and cancelled_by is not null and cancellation_reason is not null)
  )
);

create table public.whatsmedi_medication_reminder_occurrences (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  rule_id uuid not null references public.whatsmedi_medication_reminder_rules(id) on delete restrict,
  -- A daily rule identifies one wall-clock occurrence.  The local calendar
  -- date, rather than its UTC rendering, remains stable across a DST fallback.
  local_date date not null,
  due_at timestamptz not null,
  status text not null default 'delivery_pending' check(status in ('delivery_pending','snoozed','cancelled')),
  snoozed_until timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id) on delete restrict,
  unique(rule_id,local_date),
  check((status='snoozed' and snoozed_until is not null) or (status<>'snoozed' and snoozed_until is null))
);

-- The command journal deliberately stores only a canonical payload digest and
-- bounded result IDs, never medication/dose/schedule content.
create table public.whatsmedi_medication_reminder_commands (
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  command_key text not null check(length(command_key) between 8 and 200),
  actor_id uuid not null references auth.users(id),
  operation text not null check(operation in (
    'medication_reminder.create','medication_reminder.pause',
    'medication_reminder.resume','medication_reminder.cancel',
    'medication_reminder.materialize_due','medication_reminder.snooze'
  )),
  payload_sha256 text not null check(payload_sha256 ~ '^[a-f0-9]{64}$'),
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key(account_id,person_id,command_key),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id) on delete restrict
);

create index whatsmedi_medication_reminder_rules_owner_idx
  on public.whatsmedi_medication_reminder_rules(account_id,person_id,status,medication_id);
create index whatsmedi_medication_reminder_occurrences_due_idx
  on public.whatsmedi_medication_reminder_occurrences(account_id,person_id,status,due_at);

alter table public.whatsmedi_medication_reminder_rules enable row level security;
alter table public.whatsmedi_medication_reminder_occurrences enable row level security;
alter table public.whatsmedi_medication_reminder_commands enable row level security;
revoke all on public.whatsmedi_medication_reminder_rules,
  public.whatsmedi_medication_reminder_occurrences,
  public.whatsmedi_medication_reminder_commands
from public,anon,authenticated,service_role;

create function public.whatsmedi_medication_reminder_guard(
  p_account uuid,
  p_actor uuid,
  p_person uuid,
  p_write boolean
)
returns void
language plpgsql
security definer
set search_path=pg_catalog,pg_temp
as $$
begin
  perform public.whatsmedi_require_permission(
    p_account,p_actor,case when p_write then 'clinical:write' else 'clinical:read' end
  );
  perform 1 from public.whatsmedi_person_accounts
    where account_id=p_account and person_id=p_person and status='active'
    for share;
  if not found then
    raise exception 'Person outside active account' using errcode='42501';
  end if;
  perform 1 from public.whatsmedi_person_authorizations
    where account_id=p_account and person_id=p_person
      and actor_type='provider' and actor_id=p_actor::text
      and purpose='medication_action' and status='active'
      and granted_at<=now() and (expires_at is null or expires_at>now())
    for share;
  if not found then
    raise exception 'Active medication-action consent required' using errcode='42501';
  end if;
end $$;

create function public.whatsmedi_medication_reminder_apply(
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
  v_rule public.whatsmedi_medication_reminder_rules%rowtype;
  v_prior public.whatsmedi_medication_reminder_commands%rowtype;
  v_medication uuid;
  v_occurrence uuid;
  v_existing uuid;
  v_due_at timestamptz;
  v_canonical_due_at timestamptz;
  v_snoozed_until timestamptz;
  v_local_date date;
  v_result jsonb;
  v_rule_id uuid;
  v_reason text;
begin
  if p_key is null or length(p_key) not between 8 and 200
    or p_operation not in ('create','pause','resume','cancel','materialize_due','snooze')
    or jsonb_typeof(p_payload)<>'object'
    or p_payload_sha256 is null or p_payload_sha256 !~ '^[a-f0-9]{64}$'
    or coalesce(p_payload->>'personId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Invalid medication reminder command' using errcode='22023';
  end if;
  v_person := (p_payload->>'personId')::uuid;
  perform public.whatsmedi_medication_reminder_guard(p_account,p_actor,v_person,true);
  perform pg_advisory_xact_lock(hashtextextended('medication-reminder:'||p_account::text||':'||v_person::text||':'||p_key,0));
  select * into v_prior from public.whatsmedi_medication_reminder_commands
    where account_id=p_account and person_id=v_person and command_key=p_key;
  if found then
    if v_prior.actor_id<>p_actor
      or v_prior.operation<>('medication_reminder.'||p_operation)
      or v_prior.payload_sha256<>p_payload_sha256 then
      raise exception 'Medication reminder command conflict' using errcode='23505';
    end if;
    return v_prior.result || jsonb_build_object('replayed',true);
  end if;

  if p_operation='create' then
    if coalesce(p_payload->>'medicationId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or p_payload->>'scheduleSource' not in ('user_confirmed','provider_confirmed','document_verified')
      or nullif(trim(p_payload->>'scheduleReference'),'') is null
      or length(p_payload->>'scheduleReference')>240
      or coalesce(p_payload->>'localTime','') !~ '^(?:[01][0-9]|2[0-3]):[0-5][0-9]$'
      or coalesce(p_payload->>'timezone','') !~ '^[A-Za-z][A-Za-z0-9_+./-]{0,127}$'
      or coalesce(p_payload->>'startDate','') !~ '^\d{4}-\d\d-\d\d$'
      or (p_payload ? 'endDate' and p_payload->>'endDate' is not null and p_payload->>'endDate' !~ '^\d{4}-\d\d-\d\d$') then
      raise exception 'Invalid medication reminder rule' using errcode='22023';
    end if;
    if not exists(select 1 from pg_timezone_names where name=p_payload->>'timezone') then
      raise exception 'Recognised IANA timezone required' using errcode='22023';
    end if;
    if (p_payload ? 'endDate' and p_payload->>'endDate' is not null)
      and (p_payload->>'endDate')::date < (p_payload->>'startDate')::date then
      raise exception 'Reminder end date precedes start date' using errcode='22023';
    end if;
    v_medication := (p_payload->>'medicationId')::uuid;
    if not exists(
      select 1 from public.whatsmedi_health_medications m
       where m.id=v_medication and m.account_id=p_account and m.person_id=v_person
         and m.status='active' and m.verification_status='verified'
         and m.source<>'ai_suggested'
    ) then
      raise exception 'Verified non-AI active medication required' using errcode='42501';
    end if;
    insert into public.whatsmedi_medication_reminder_rules(
      account_id,person_id,medication_id,schedule_source,schedule_reference,
      local_time,timezone,start_date,end_date,created_by
    ) values(
      p_account,v_person,v_medication,p_payload->>'scheduleSource',trim(p_payload->>'scheduleReference'),
      (p_payload->>'localTime')::time,p_payload->>'timezone',(p_payload->>'startDate')::date,
      case when p_payload ? 'endDate' and p_payload->>'endDate' is not null then (p_payload->>'endDate')::date else null end,
      p_actor
    ) returning id into v_rule_id;
    v_result:=jsonb_build_object('ruleId',v_rule_id,'status','active','replayed',false);
  else
    if coalesce(p_payload->>'ruleId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Medication reminder rule identifier required' using errcode='22023';
    end if;
    v_rule_id:=(p_payload->>'ruleId')::uuid;
    select * into v_rule from public.whatsmedi_medication_reminder_rules
      where id=v_rule_id and account_id=p_account and person_id=v_person
      for update;
    if v_rule.id is null then
      raise exception 'Medication reminder rule outside account/person' using errcode='42501';
    end if;

    if p_operation='pause' then
      if v_rule.status<>'active' then raise exception 'Only active reminder rules can pause' using errcode='55000'; end if;
      update public.whatsmedi_medication_reminder_rules set status='paused',paused_at=now() where id=v_rule.id;
      v_result:=jsonb_build_object('ruleId',v_rule.id,'status','paused','replayed',false);
    elsif p_operation='resume' then
      if v_rule.status<>'paused' then raise exception 'Only paused reminder rules can resume' using errcode='55000'; end if;
      if v_rule.end_date is not null and v_rule.end_date<current_date then
        raise exception 'Expired reminder rule cannot resume' using errcode='42501';
      end if;
      if not exists(select 1 from public.whatsmedi_health_medications m where m.id=v_rule.medication_id
        and m.account_id=p_account and m.person_id=v_person and m.status='active'
        and m.verification_status='verified' and m.source<>'ai_suggested') then
        raise exception 'Verified non-AI active medication required' using errcode='42501';
      end if;
      update public.whatsmedi_medication_reminder_rules set status='active',paused_at=null where id=v_rule.id;
      v_result:=jsonb_build_object('ruleId',v_rule.id,'status','active','replayed',false);
    elsif p_operation='cancel' then
      v_reason:=nullif(trim(p_payload->>'reason'),'');
      if v_rule.status='cancelled' then raise exception 'Reminder rule already cancelled' using errcode='55000'; end if;
      if v_reason is null or length(v_reason)>1000 then
        raise exception 'Cancellation reason required' using errcode='22023';
      end if;
      update public.whatsmedi_medication_reminder_rules
        set status='cancelled',cancelled_at=now(),cancelled_by=p_actor,cancellation_reason=v_reason
        where id=v_rule.id;
      update public.whatsmedi_medication_reminder_occurrences
        set status='cancelled',snoozed_until=null,updated_at=now()
        where rule_id=v_rule.id and status in ('delivery_pending','snoozed');
      v_result:=jsonb_build_object('ruleId',v_rule.id,'status','cancelled','replayed',false);
    elsif p_operation='materialize_due' then
      if v_rule.status<>'active' then raise exception 'Active reminder rule required' using errcode='42501'; end if;
      if coalesce(p_payload->>'dueAt','') !~ '^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$' then
        raise exception 'Reminder due instant required' using errcode='22023';
      end if;
      v_due_at:=(p_payload->>'dueAt')::timestamptz;
      v_local_date:=(v_due_at at time zone v_rule.timezone)::date;
      if v_local_date<v_rule.start_date or (v_rule.end_date is not null and v_local_date>v_rule.end_date)
        or (v_due_at at time zone v_rule.timezone)::time<>v_rule.local_time then
        raise exception 'Due instant is outside the confirmed reminder schedule' using errcode='22023';
      end if;
      -- PostgreSQL resolves a repeated local wall time to the standard-time
      -- occurrence.  Require that same canonical instant from every caller so
      -- a fallback hour cannot produce a second delivery_pending reminder.
      v_canonical_due_at:=make_timestamptz(
        extract(year from v_local_date)::integer,
        extract(month from v_local_date)::integer,
        extract(day from v_local_date)::integer,
        extract(hour from v_rule.local_time)::integer,
        extract(minute from v_rule.local_time)::integer,
        0,
        v_rule.timezone
      );
      if v_due_at<>v_canonical_due_at then
        raise exception 'Due instant is not the canonical local reminder occurrence' using errcode='22023';
      end if;
      if not exists(select 1 from public.whatsmedi_health_medications m where m.id=v_rule.medication_id
        and m.account_id=p_account and m.person_id=v_person and m.status='active'
        and m.verification_status='verified' and m.source<>'ai_suggested') then
        raise exception 'Verified non-AI active medication required' using errcode='42501';
      end if;
      insert into public.whatsmedi_medication_reminder_occurrences(
        account_id,person_id,rule_id,local_date,due_at,created_by
      ) values(p_account,v_person,v_rule.id,v_local_date,v_due_at,p_actor)
      on conflict(rule_id,local_date) do nothing returning id into v_occurrence;
      if v_occurrence is null then
        select id,due_at into v_existing,v_due_at from public.whatsmedi_medication_reminder_occurrences
          where rule_id=v_rule.id and local_date=v_local_date;
        v_result:=jsonb_build_object('ruleId',v_rule.id,'occurrenceId',v_existing,
          'dueAt',v_due_at,'status','delivery_pending','replayed',true);
      else
        v_result:=jsonb_build_object('ruleId',v_rule.id,'occurrenceId',v_occurrence,
          'dueAt',v_due_at,'status','delivery_pending','replayed',false);
      end if;
    else
      if coalesce(p_payload->>'occurrenceId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        or coalesce(p_payload->>'snoozedUntil','') !~ '^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$' then
        raise exception 'Reminder occurrence and snooze instant required' using errcode='22023';
      end if;
      v_occurrence:=(p_payload->>'occurrenceId')::uuid;
      v_snoozed_until:=(p_payload->>'snoozedUntil')::timestamptz;
      if not exists(select 1 from public.whatsmedi_medication_reminder_occurrences o
        where o.id=v_occurrence and o.rule_id=v_rule.id and o.account_id=p_account
          and o.person_id=v_person and o.status='delivery_pending' and v_snoozed_until>o.due_at) then
        raise exception 'Pending reminder occurrence required for snooze' using errcode='42501';
      end if;
      update public.whatsmedi_medication_reminder_occurrences
        set status='snoozed',snoozed_until=v_snoozed_until,updated_at=now()
        where id=v_occurrence;
      v_result:=jsonb_build_object('ruleId',v_rule.id,'occurrenceId',v_occurrence,
        'status','snoozed','snoozedUntil',v_snoozed_until,'replayed',false);
    end if;
  end if;

  insert into public.whatsmedi_medication_reminder_commands(
    account_id,person_id,command_key,actor_id,operation,payload_sha256,result
  ) values(
    p_account,v_person,p_key,p_actor,'medication_reminder.'||p_operation,p_payload_sha256,v_result
  );
  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(
    p_account,p_key,'medication_reminder.'||p_operation,
    jsonb_build_object('personId',v_person,'ruleId',v_result->>'ruleId',
      'occurrenceId',v_result->>'occurrenceId','status',v_result->>'status')
  );
  return v_result;
end $$;

create function public.whatsmedi_medication_reminder_snapshot(
  p_account uuid,
  p_actor uuid,
  p_person uuid
)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,pg_temp
as $$
declare v_result jsonb;
begin
  perform public.whatsmedi_medication_reminder_guard(p_account,p_actor,p_person,false);
  v_result:=jsonb_build_object(
    'rules',coalesce((select jsonb_agg(jsonb_build_object(
      'id',r.id,'medicationId',r.medication_id,'scheduleSource',r.schedule_source,
      'localTime',to_char(r.local_time,'HH24:MI'),'timezone',r.timezone,
      'startDate',r.start_date,'endDate',r.end_date,'status',r.status,
      'createdAt',r.created_at
    ) order by r.created_at,r.id) from public.whatsmedi_medication_reminder_rules r
      where r.account_id=p_account and r.person_id=p_person),'[]'::jsonb),
    'occurrences',coalesce((select jsonb_agg(jsonb_build_object(
      'id',o.id,'ruleId',o.rule_id,'dueAt',o.due_at,'status',o.status,
      'snoozedUntil',o.snoozed_until,'createdAt',o.created_at
    ) order by o.due_at,o.id) from public.whatsmedi_medication_reminder_occurrences o
      where o.account_id=p_account and o.person_id=p_person),'[]'::jsonb)
  );
  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(p_account,gen_random_uuid()::text,'medication_reminder.read',jsonb_build_object('personId',p_person));
  return v_result;
end $$;

-- A caregiver never borrows clinical operator authority. This is a narrow
-- server-only read projection that requires both the subject's active
-- medication consent and the exact durable MANAGE_REMINDERS grant.
create function public.whatsmedi_medication_reminder_caregiver_snapshot(
  p_account uuid,
  p_actor uuid,
  p_person uuid
)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,pg_temp
as $$
declare v_result jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  perform public.whatsmedi_caregiver_assert_scope(
    p_account,p_actor,p_person,'MANAGE_REMINDERS'
  );
  if not exists(
    select 1 from public.whatsmedi_person_authorizations
    where account_id=p_account and person_id=p_person
      and actor_type='patient' and actor_id=p_person::text
      and relationship='self' and purpose='medication_action'
      and status='active' and granted_at<=now()
      and (expires_at is null or expires_at>now())
  ) then
    raise exception 'Active subject medication consent required' using errcode='42501';
  end if;
  v_result:=jsonb_build_object(
    'rules',coalesce((select jsonb_agg(jsonb_build_object(
      'id',r.id,'medicationId',r.medication_id,'scheduleSource',r.schedule_source,
      'localTime',to_char(r.local_time,'HH24:MI'),'timezone',r.timezone,
      'startDate',r.start_date,'endDate',r.end_date,'status',r.status,
      'createdAt',r.created_at
    ) order by r.created_at,r.id) from public.whatsmedi_medication_reminder_rules r
      where r.account_id=p_account and r.person_id=p_person),'[]'::jsonb),
    'occurrences',coalesce((select jsonb_agg(jsonb_build_object(
      'id',o.id,'ruleId',o.rule_id,'dueAt',o.due_at,'status',o.status,
      'snoozedUntil',o.snoozed_until,'createdAt',o.created_at
    ) order by o.due_at,o.id) from public.whatsmedi_medication_reminder_occurrences o
      where o.account_id=p_account and o.person_id=p_person),'[]'::jsonb)
  );
  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(
    p_account,gen_random_uuid()::text,'medication_reminder.caregiver_read',
    jsonb_build_object('personId',p_person,'actorId',p_actor)
  );
  return v_result;
end $$;

revoke all on function public.whatsmedi_medication_reminder_guard(uuid,uuid,uuid,boolean),
  public.whatsmedi_medication_reminder_apply(uuid,uuid,text,text,jsonb,text),
  public.whatsmedi_medication_reminder_snapshot(uuid,uuid,uuid),
  public.whatsmedi_medication_reminder_caregiver_snapshot(uuid,uuid,uuid)
from public,anon,authenticated;
grant execute on function public.whatsmedi_medication_reminder_apply(uuid,uuid,text,text,jsonb,text),
  public.whatsmedi_medication_reminder_snapshot(uuid,uuid,uuid),
  public.whatsmedi_medication_reminder_caregiver_snapshot(uuid,uuid,uuid)
to service_role;

notify pgrst,'reload schema';
commit;
