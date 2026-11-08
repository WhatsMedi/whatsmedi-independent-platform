-- Existing canonical release control plane: fail closed on absent gates,
-- serialize writes per environment, and invalidate downstream acceptance.
create or replace function public.whatsmedi_release_gate_record(
  p_environment text, p_gate_code text, p_status text, p_evidence_class text,
  p_source text, p_reference text, p_summary text, p_evidence jsonb,
  p_actor uuid default null
) returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
declare
  v_seq integer;
  v_id uuid;
  v_result jsonb;
  v_blockers jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  if p_environment is null or p_environment not in ('local','preview','production')
     or p_status is null or p_status not in ('PASS','PARTIAL','BLOCKED','FAIL')
     or p_evidence_class is null or p_evidence_class not in
       ('source','db_runtime','hosted_runtime','security','reliability','real_pilot','operator')
     or nullif(btrim(p_source),'') is null or nullif(btrim(p_summary),'') is null
     or p_evidence is null or jsonb_typeof(p_evidence) is distinct from 'object' then
    raise exception 'Invalid release gate evidence' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('whatsmedi-release:'||p_environment,0));
  if (select count(*) from public.whatsmedi_release_gate_definitions
      where gate_code='G'||sequence::text and sequence between 1 and 8) <> 8 then
    raise exception 'Canonical eight gate definitions required' using errcode='23514';
  end if;
  select sequence into v_seq from public.whatsmedi_release_gate_definitions
  where gate_code=p_gate_code and sequence between 1 and 8;
  if v_seq is null then raise exception 'Unknown release gate' using errcode='22023'; end if;
  if not exists(select 1 from public.whatsmedi_release_gate_state
      where environment=p_environment and gate_code=p_gate_code) then
    raise exception 'Target gate state missing; repair explicitly' using errcode='23514';
  end if;
  if p_status='PASS' then
    select coalesce(jsonb_agg(jsonb_build_object('gate',d.gate_code,
      'status',coalesce(s.status,'MISSING')) order by d.sequence),'[]'::jsonb)
    into v_blockers
    from public.whatsmedi_release_gate_definitions d
    left join public.whatsmedi_release_gate_state s
      on s.gate_code=d.gate_code and s.environment=p_environment
    where d.sequence<v_seq and s.status is distinct from 'PASS';
    if jsonb_array_length(v_blockers)>0 then
      raise exception 'Earlier gates must PASS before this gate can PASS'
        using errcode='23514',detail=v_blockers::text;
    end if;
    if p_gate_code='G8' and (p_evidence_class<>'real_pilot' or not
       (p_evidence @> '{"realUser":true,"realProvider":true,"verifiedCompletion":true}'::jsonb)) then
      raise exception 'G8 requires genuine real-pilot evidence and boolean attestations'
        using errcode='23514';
    end if;
  end if;
  insert into public.whatsmedi_release_gate_evidence(
    environment,gate_code,status,evidence_class,source,reference,summary,evidence,actor_id)
  values(p_environment,p_gate_code,p_status,p_evidence_class,p_source,p_reference,
    p_summary,p_evidence,p_actor) returning id into v_id;
  update public.whatsmedi_release_gate_state set status=p_status,summary=p_summary,
    last_evidence_id=v_id,version=version+1,updated_at=now()
  where environment=p_environment and gate_code=p_gate_code;
  if p_status<>'PASS' then
    with invalidated as (
      insert into public.whatsmedi_release_gate_evidence(
        environment,gate_code,status,evidence_class,source,reference,summary,evidence,actor_id)
      select s.environment,s.gate_code,'BLOCKED','operator','release_gate_dependency_invalidation',
        v_id::text,'Upstream gate '||p_gate_code||' no longer passes; revalidation required.',
        jsonb_build_object('upstreamGate',p_gate_code,'upstreamEvidenceId',v_id,
          'previousEvidenceId',s.last_evidence_id),p_actor
      from public.whatsmedi_release_gate_state s
      join public.whatsmedi_release_gate_definitions d on d.gate_code=s.gate_code
      where s.environment=p_environment and d.sequence>v_seq and s.status='PASS'
      returning id,gate_code,summary
    ) update public.whatsmedi_release_gate_state s set status='BLOCKED',
        summary=i.summary,last_evidence_id=i.id,version=s.version+1,updated_at=now()
      from invalidated i where s.environment=p_environment and s.gate_code=i.gate_code;
  end if;
  select jsonb_build_object('environment',environment,'gateCode',gate_code,'status',status,
    'evidenceId',last_evidence_id,'version',version,'updatedAt',updated_at)
  into v_result from public.whatsmedi_release_gate_state
  where environment=p_environment and gate_code=p_gate_code;
  return v_result;
end $$;

create or replace function public.whatsmedi_release_gate_snapshot(p_environment text)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$
declare v_gates jsonb; v_first jsonb; v_ready boolean; v_complete boolean;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  if p_environment is null or p_environment not in ('local','preview','production') then
    raise exception 'Invalid release environment' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock_shared(hashtextextended('whatsmedi-release:'||p_environment,0));
  select count(*)=8 and bool_and(s.gate_code is not null
      and d.gate_code='G'||d.sequence::text),
    count(*)=8 and bool_and(s.status is not distinct from 'PASS'
      and d.gate_code='G'||d.sequence::text),
    coalesce(jsonb_agg(jsonb_build_object(
      'gateCode',d.gate_code,'sequence',d.sequence,'name',d.name,
      'status',coalesce(s.status,'MISSING'),'summary',coalesce(s.summary,'Gate state missing'),
      'version',s.version,'updatedAt',s.updated_at,
      'lastEvidence',case when e.id is null then null else jsonb_build_object(
        'id',e.id,'class',e.evidence_class,'source',e.source,'reference',e.reference,
        'status',e.status,'createdAt',e.created_at,'evidence',e.evidence) end)
      order by d.sequence),'[]'::jsonb)
  into v_complete,v_ready,v_gates
  from public.whatsmedi_release_gate_definitions d
  left join public.whatsmedi_release_gate_state s
    on s.gate_code=d.gate_code and s.environment=p_environment
  left join public.whatsmedi_release_gate_evidence e on e.id=s.last_evidence_id;
  select g into v_first from jsonb_array_elements(v_gates) g
    where g->>'status'<>'PASS' order by (g->>'sequence')::integer limit 1;
  return jsonb_build_object('environment',p_environment,'launchReady',coalesce(v_ready,false),
    'gateSetComplete',coalesce(v_complete,false),'firstBlockingGate',v_first,
    'gates',v_gates,'generatedAt',now());
end $$;

revoke execute on function public.whatsmedi_release_gate_record(text,text,text,text,text,text,text,jsonb,uuid)
  from public,anon,authenticated;
grant execute on function public.whatsmedi_release_gate_record(text,text,text,text,text,text,text,jsonb,uuid)
  to service_role;
revoke execute on function public.whatsmedi_release_gate_snapshot(text) from public,anon,authenticated;
grant execute on function public.whatsmedi_release_gate_snapshot(text) to service_role;

