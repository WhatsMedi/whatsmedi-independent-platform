-- Forward-only Health OS reconciliation. This migration intentionally does not
-- replay the historical one-value foundation migration, whose operational-role
-- tables conflict with the currently deployed operator boundary.
begin;

-- The deployed operator function admits workspace agents. Health OS requires
-- an explicit clinical authority, so only existing owner/admin roles satisfy
-- clinical:read and clinical:write until a separately-authorised staff-role
-- model is present.
create or replace function public.whatsmedi_require_permission(
  p_account uuid,
  p_actor uuid,
  p_permission text
)
returns void
language plpgsql
security definer
set search_path=pg_catalog,pg_temp
as $$
declare
  v_role text;
begin
  if to_regprocedure('public.whatsmedi_require_operator(uuid,uuid,boolean)') is not null then
    execute 'select public.whatsmedi_require_operator($1,$2,false)' using p_account,p_actor;
  elsif to_regprocedure('public.whatsmedi_require_operator(uuid,uuid)') is not null then
    execute 'select public.whatsmedi_require_operator($1,$2)' using p_account,p_actor;
  else
    raise exception 'Operator authority function unavailable' using errcode='42501';
  end if;

  if p_permission is null or p_permission not in (
    'workspace:read',
    'operations:read',
    'operations:write',
    'clinical:read',
    'clinical:write',
    'value:read',
    'finance:read',
    'settings:write'
  ) then
    raise exception 'Permission denied' using errcode='42501';
  end if;

  -- Do not alter the existing non-clinical operator policy. Health OS is the
  -- only reconciled domain and requires a stronger, explicit clinical role.
  if p_permission not in ('clinical:read','clinical:write') then
    return;
  end if;

  select p.account_role::text into v_role
  from public.profiles p
  where p.account_id=p_account and p.user_id=p_actor;

  if v_role is null or v_role not in ('owner','admin') then
    raise exception 'Clinical permission denied' using errcode='42501';
  end if;
end $$;

-- whatsmedi_health_ingests is created by 20260927090000_whatsmedi_health_os_transactions.sql.
alter table public.whatsmedi_health_ingests enable row level security;
revoke all on public.whatsmedi_health_ingests from public,anon,authenticated,service_role;
grant select on public.whatsmedi_health_ingests to service_role;

create or replace function public.whatsmedi_health_os_guard(
  p_account uuid,
  p_actor uuid,
  p_person uuid,
  p_purpose text,
  p_write boolean
)
returns void
language plpgsql
security definer
set search_path=pg_catalog,pg_temp
as $$
begin
  perform public.whatsmedi_require_permission(
    p_account,
    p_actor,
    case when p_write then 'clinical:write' else 'clinical:read' end
  );

  if p_purpose is distinct from 'care_coordination' then
    raise exception 'Care-coordination purpose required' using errcode='42501';
  end if;

  perform 1
  from public.whatsmedi_person_accounts
  where account_id=p_account and person_id=p_person and status='active'
  for share;
  if not found then
    raise exception 'Person outside active account' using errcode='42501';
  end if;

  perform 1
  from public.whatsmedi_person_authorizations
  where account_id=p_account
    and person_id=p_person
    and actor_type='provider'
    and actor_id=p_actor::text
    and purpose=p_purpose
    and status='active'
    and granted_at<=now()
    and (expires_at is null or expires_at>now())
  for share;
  if not found then
    raise exception 'Active purpose consent required' using errcode='42501';
  end if;
end $$;

create or replace function public.whatsmedi_health_os_snapshot(
  p_account uuid,
  p_actor uuid,
  p_person uuid,
  p_purpose text
)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,pg_temp
as $$
declare
  result jsonb;
  tbl text;
  rows jsonb;
  err text;
begin
  begin
    perform public.whatsmedi_health_os_guard(p_account,p_actor,p_person,p_purpose,false);
    result:=jsonb_build_object(
      'person',(
        select jsonb_build_object('id',id,'displayName',display_name)
        from public.whatsmedi_persons where id=p_person
      ),
      'consent',(
        select coalesce(jsonb_agg(jsonb_build_object(
          'purpose',purpose,
          'status',case when status='active' and expires_at<=now() then 'expired' else status end,
          'actorType',actor_type,
          'actorId',actor_id,
          'relationship',relationship,
          'expiresAt',expires_at
        ) order by id),'[]'::jsonb)
        from public.whatsmedi_person_authorizations
        where account_id=p_account and person_id=p_person
      )
    );
    foreach tbl in array array['conditions','medications','allergies','observations','documents','encounters','events'] loop
      execute format(
        'select coalesce(jsonb_agg(to_jsonb(t) order by t.id),''[]''::jsonb) from public.whatsmedi_health_%I t where account_id=$1 and person_id=$2',
        tbl
      ) into rows using p_account,p_person;
      result:=result||jsonb_build_object(tbl,rows);
    end loop;
    foreach tbl in array array['appointments','journeys','follow_ups','outcomes'] loop
      execute format(
        'select coalesce(jsonb_agg(to_jsonb(t) order by t.id),''[]''::jsonb) from public.whatsmedi_%I t where account_id=$1 and person_id=$2',
        tbl
      ) into rows using p_account,p_person;
      result:=result||jsonb_build_object(tbl,rows);
    end loop;
    result:=result||jsonb_build_object(
      'tasks',(
        select coalesce(jsonb_agg(to_jsonb(t) order by t.id),'[]'::jsonb)
        from public.whatsmedi_crm_actions t
        where t.account_id=p_account
          and t.journey_id in (
            select id from public.whatsmedi_journeys
            where account_id=p_account and person_id=p_person
          )
      ),
      'audit',(
        select coalesce(jsonb_agg(jsonb_build_object(
          'id',id,
          'action',action,
          'correlationId',correlation_id,
          'createdAt',created_at
        ) order by created_at,id),'[]'::jsonb)
        from public.whatsmedi_ai_audit
        where account_id=p_account and metadata->>'personId'=p_person::text
      )
    );
  exception when others then
    get stacked diagnostics err=returned_sqlstate;
    insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
    values(
      p_account,
      gen_random_uuid()::text,
      'healthos.read.denied',
      jsonb_build_object('actorId',p_actor,'personId',p_person,'code',err)
    );
    return jsonb_build_object('error',err);
  end;

  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(
    p_account,
    gen_random_uuid()::text,
    'healthos.read',
    jsonb_build_object('actorId',p_actor,'personId',p_person)
  );
  return result;
end $$;

create or replace function public.whatsmedi_health_os_record(
  p_account uuid,
  p_actor uuid,
  p_command jsonb
)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,pg_temp
as $$
declare
  person uuid;
  prior public.whatsmedi_health_ingests%rowtype;
  event public.whatsmedi_health_events%rowtype;
  domain text:=p_command->'change'->>'domain';
  kind text:=p_command->'change'->>'kind';
  key text:=p_command->>'ingestKey';
  tbl text;
  field text;
  status_field text;
  effective_field text;
  row_json jsonb;
  old_row jsonb;
  resource uuid;
  terminal boolean;
  status text:=p_command->'change'->>'status';
  event_type text:=p_command->>'eventType';
  err text;
begin
  begin
    person:=(p_command->>'personId')::uuid;
    perform public.whatsmedi_health_os_guard(p_account,p_actor,person,p_command->>'purpose',true);
    if jsonb_typeof(p_command)<>'object'
      or key is null
      or length(key) not between 8 and 128
      or event_type is null
      or event_type !~ '^[a-z][a-z0-9_.]{0,79}$'
      or kind is null
      or kind not in ('create','update')
      or status is null then
      raise exception 'Invalid command' using errcode='22023';
    end if;

    perform pg_advisory_xact_lock(
      hashtextextended('healthos:'||p_account::text||':'||person::text||':'||key,0)
    );
    select * into prior
    from public.whatsmedi_health_ingests
    where account_id=p_account and person_id=person and ingest_key=key;
    if found then
      if prior.actor_id<>p_actor or prior.payload<>p_command then
        raise exception 'Ingest key conflict' using errcode='23505';
      end if;
      select * into event from public.whatsmedi_health_events where id=prior.event_id;
      insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
      values(
        p_account,
        key,
        'healthos.replay',
        jsonb_build_object('actorId',p_actor,'personId',person,'eventId',event.id)
      );
      return jsonb_build_object('event',to_jsonb(event),'replayed',true);
    end if;

    tbl:=case domain
      when 'condition' then 'whatsmedi_health_conditions'
      when 'medication' then 'whatsmedi_health_medications'
      when 'allergy' then 'whatsmedi_health_allergies'
      when 'observation' then 'whatsmedi_health_observations'
      when 'document' then 'whatsmedi_health_documents'
      when 'encounter' then 'whatsmedi_health_encounters'
    end;
    if tbl is null then
      raise exception 'Unknown health domain' using errcode='22023';
    end if;
    field:=case domain
      when 'condition' then 'display_text'
      when 'medication' then 'medication_name'
      when 'allergy' then 'allergen'
      when 'observation' then 'display_text'
      else 'title'
    end;
    status_field:=case domain
      when 'document' then 'extraction_status'
      when 'observation' then 'interpretation'
      else 'status'
    end;
    effective_field:=case domain
      when 'condition' then 'onset_date'
      when 'medication' then 'start_date'
      when 'observation' then 'measured_at'
      when 'document' then 'document_date'
      when 'encounter' then 'occurred_at'
    end;
    if (p_command->>'timestamp') is null
      or not isfinite((p_command->>'timestamp')::timestamptz) then
      raise exception 'Timestamp required' using errcode='22023';
    end if;

    if kind='create' then
      if nullif(trim(p_command->'change'->>'displayText'),'') is null then
        raise exception 'Display text required' using errcode='22023';
      end if;
      resource:=gen_random_uuid();
      row_json:=jsonb_build_object(
        'id',resource,
        'account_id',p_account,
        'person_id',person,
        'source',p_command->>'source',
        'source_reference','healthos:'||key,
        'verification_status','unverified',
        'recorded_by',p_actor,
        'recorded_at',now(),
        'created_at',now(),
        'updated_at',now(),
        field,p_command->'change'->>'displayText',
        status_field,status
      );
      if effective_field is not null then
        row_json:=row_json||jsonb_build_object(
          effective_field,
          coalesce(p_command->'change'->>'effectiveAt',p_command->>'timestamp')
        );
      end if;
      if domain='observation' then
        if coalesce(jsonb_typeof(p_command->'change'->'valueNumeric'),'null') not in ('number','null')
          or coalesce(jsonb_typeof(p_command->'change'->'valueText'),'null') not in ('string','null')
          or ((p_command->'change'->>'valueNumeric') is null
            and (p_command->'change'->>'valueText') is null)
          or abs((p_command->'change'->>'valueNumeric')::numeric)>9007199254740991 then
          raise exception 'Canonical observation value required' using errcode='22023';
        end if;
        if exists(
          select 1 from jsonb_each(p_command->'change') x
          where x.key in ('unit','code','codeSystem')
            and jsonb_typeof(x.value) not in ('string','null')
        ) then
          raise exception 'Invalid observation descriptor' using errcode='22023';
        end if;
        row_json:=row_json||jsonb_build_object(
          'value_numeric',p_command->'change'->'valueNumeric',
          'value_text',p_command->'change'->'valueText',
          'unit',p_command->'change'->'unit',
          'code',p_command->'change'->'code',
          'code_system',p_command->'change'->'codeSystem'
        );
      end if;
      if domain='document' then
        row_json:=row_json||jsonb_build_object('document_type','report');
      end if;
      if domain='encounter' then
        row_json:=row_json||jsonb_build_object('encounter_type','care_record');
      end if;
      execute format(
        'insert into public.%I select * from jsonb_populate_record(null::public.%I,$1)',
        tbl,
        tbl
      ) using row_json;
    else
      resource:=(p_command->'change'->>'entityId')::uuid;
      execute format(
        'select to_jsonb(t) from public.%I t where id=$1 and account_id=$2 and person_id=$3 for update',
        tbl
      ) into old_row using resource,p_account,person;
      if old_row is null then
        raise exception 'Health fact outside person/account' using errcode='42501';
      end if;
      terminal:=old_row->>'verification_status' in ('rejected','superseded')
        or old_row->>status_field in ('resolved','inactive','stopped','completed','cancelled');
      if terminal or domain='observation' then
        raise exception 'Terminal or immutable fact requires a new record' using errcode='55000';
      end if;
      execute format(
        'update public.%I set %I=$1 where id=$2 and account_id=$3 and person_id=$4',
        tbl,
        status_field
      ) using status,resource,p_account,person;
    end if;

    insert into public.whatsmedi_health_events(
      account_id,
      person_id,
      event_type,
      title,
      metadata,
      source,
      source_reference,
      recorded_by,
      occurred_at
    ) values(
      p_account,
      person,
      'healthos.'||event_type,
      event_type,
      jsonb_build_object(
        'gate','3',
        'ingestKey',key,
        'relatedType',domain,
        'relatedId',resource,
        'correlationId',coalesce(p_command->>'correlationId',key),
        'priorStatus',old_row->>status_field,
        'status',status,
        'displayText',case when kind='create' then p_command->'change'->>'displayText' else old_row->>field end
      ) || case when domain='observation' then jsonb_build_object(
        'valueNumeric',row_json->'value_numeric',
        'valueText',row_json->'value_text',
        'unit',row_json->'unit',
        'code',row_json->'code',
        'codeSystem',row_json->'code_system',
        'measuredAt',row_json->'measured_at'
      ) else '{}'::jsonb end,
      (p_command->>'source')::public.whatsmedi_health_source,
      'healthos:'||key,
      p_actor,
      (p_command->>'timestamp')::timestamptz
    ) returning * into event;
    insert into public.whatsmedi_health_ingests
    values(p_account,person,key,p_actor,p_command,event.id,now());
    insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
    values(
      p_account,
      coalesce(p_command->>'correlationId',key),
      'healthos.record',
      jsonb_build_object('personId',person,'actorId',p_actor,'eventId',event.id,'ingestKey',key)
    );
  exception when others then
    get stacked diagnostics err=returned_sqlstate;
    insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
    values(
      p_account,
      coalesce(key,gen_random_uuid()::text),
      'healthos.record.denied',
      jsonb_build_object('actorId',p_actor,'personId',person,'code',err)
    );
    return jsonb_build_object('error',err);
  end;
  return jsonb_build_object('event',to_jsonb(event),'replayed',false);
end $$;

create or replace function public.whatsmedi_health_os_immutable_event()
returns trigger
language plpgsql
set search_path=pg_catalog,pg_temp
as $$
begin
  if old.metadata->>'gate'='3' then
    raise exception 'Health OS history is append-only' using errcode='55000';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists whatsmedi_health_os_history_guard on public.whatsmedi_health_events;
create trigger whatsmedi_health_os_history_guard
before update or delete on public.whatsmedi_health_events
for each row execute function public.whatsmedi_health_os_immutable_event();

revoke all on function public.whatsmedi_require_permission(uuid,uuid,text),
  public.whatsmedi_health_os_guard(uuid,uuid,uuid,text,boolean),
  public.whatsmedi_health_os_snapshot(uuid,uuid,uuid,text),
  public.whatsmedi_health_os_record(uuid,uuid,jsonb),
  public.whatsmedi_health_os_immutable_event()
from public,anon,authenticated;
grant execute on function public.whatsmedi_require_permission(uuid,uuid,text),
  public.whatsmedi_health_os_snapshot(uuid,uuid,uuid,text),
  public.whatsmedi_health_os_record(uuid,uuid,jsonb)
to service_role;
notify pgrst,'reload schema';
commit;
