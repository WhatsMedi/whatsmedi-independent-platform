
create table if not exists public.whatsmedi_release_gate_definitions (
  gate_code text primary key,
  sequence integer not null unique check (sequence between 1 and 8),
  name text not null,
  purpose text not null,
  pass_rule text not null,
  created_at timestamptz not null default now()
);

insert into public.whatsmedi_release_gate_definitions(gate_code,sequence,name,purpose,pass_rule)
values
('G1',1,'Contracts / Architecture','Canonical contracts, ownership boundaries, and one-system architecture are explicit and non-conflicting.','PASS only when canonical contracts are source-proven and no unresolved architecture contradiction remains.'),
('G2',2,'CRM / Journey','Canonical journey and WaPilot/CRM relationship spine are wired without a second CRM.','PASS only when journey state and CRM actions are durably linked and readable.'),
('G3',3,'Health OS','Longitudinal healthcare state, provenance, consent-aware reads/writes, and continuity are durable.','PASS only when Health OS state is authoritative for health context and does not own transaction truth.'),
('G4',4,'MedCareGPT / Agents / Actions','Intelligence, agent routing, safety/policy, authorization, and deterministic action execution are connected.','PASS only when recommendation, authorization, execution, and completion remain distinct and auditable.'),
('G5',5,'Real Provider Transaction','A provider transaction can be matched, requested, acted on, fulfilled/recovered, completed, and read back truthfully.','PASS requires durable provider transaction truth and no fabricated fulfilment/completion.'),
('G6',6,'Security / Consent / Audit','Identity, consent, authorization, isolation, provenance, audit, and negative security paths are enforced.','PASS only when critical launch surfaces have runtime negative proof and no launch-blocking security finding remains.'),
('G7',7,'Production / Reliability','Hosted runtime, idempotency, retries, observability, deployment integrity, and recovery are production-ready.','PASS only after hosted environment proof and reliability gates pass for the launch slice.'),
('G8',8,'Real-User Pilot','Real seeker and real provider complete a verified healthcare journey with follow-up/outcome continuity.','PASS requires realUser=true, realProvider=true, verifiedCompletion=true, and no synthetic-only evidence.')
on conflict(gate_code) do update set
  sequence=excluded.sequence,
  name=excluded.name,
  purpose=excluded.purpose,
  pass_rule=excluded.pass_rule;

create table if not exists public.whatsmedi_release_gate_evidence (
  id uuid primary key default gen_random_uuid(),
  environment text not null check (environment in ('local','preview','production')),
  gate_code text not null references public.whatsmedi_release_gate_definitions(gate_code),
  status text not null check (status in ('PASS','PARTIAL','BLOCKED','FAIL')),
  evidence_class text not null check (
    evidence_class in ('source','db_runtime','hosted_runtime','security','reliability','real_pilot','operator')
  ),
  source text not null,
  reference text,
  summary text not null,
  evidence jsonb not null default '{}'::jsonb,
  actor_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists whatsmedi_release_gate_evidence_env_gate_idx
  on public.whatsmedi_release_gate_evidence(environment,gate_code,created_at desc);

alter table public.whatsmedi_release_gate_evidence enable row level security;

create table if not exists public.whatsmedi_release_gate_state (
  environment text not null check (environment in ('local','preview','production')),
  gate_code text not null references public.whatsmedi_release_gate_definitions(gate_code),
  status text not null check (status in ('NOT_STARTED','PASS','PARTIAL','BLOCKED','FAIL')),
  summary text not null,
  last_evidence_id uuid references public.whatsmedi_release_gate_evidence(id),
  version integer not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  primary key(environment,gate_code)
);

alter table public.whatsmedi_release_gate_state enable row level security;

insert into public.whatsmedi_release_gate_state(environment,gate_code,status,summary)
select env, d.gate_code, 'NOT_STARTED', 'No evidence recorded.'
from (values ('local'),('preview'),('production')) as e(env)
cross join public.whatsmedi_release_gate_definitions d
on conflict(environment,gate_code) do nothing;

create or replace function public.whatsmedi_release_gate_record(
  p_environment text,
  p_gate_code text,
  p_status text,
  p_evidence_class text,
  p_source text,
  p_reference text,
  p_summary text,
  p_evidence jsonb,
  p_actor uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_gate_seq integer;
  v_evidence_id uuid;
  v_prev_blockers jsonb;
  v_effective_status text:=p_status;
  v_result jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  if p_environment not in ('local','preview','production')
     or p_status not in ('PASS','PARTIAL','BLOCKED','FAIL')
     or p_evidence_class not in ('source','db_runtime','hosted_runtime','security','reliability','real_pilot','operator')
     or nullif(trim(p_source),'') is null
     or nullif(trim(p_summary),'') is null
     or jsonb_typeof(coalesce(p_evidence,'{}'::jsonb)) <> 'object' then
    raise exception 'Invalid release gate evidence' using errcode='22023';
  end if;

  select sequence into v_gate_seq
  from public.whatsmedi_release_gate_definitions
  where gate_code=p_gate_code;

  if v_gate_seq is null then
    raise exception 'Unknown release gate' using errcode='22023';
  end if;

  if p_status='PASS' and v_gate_seq>1 then
    select coalesce(jsonb_agg(jsonb_build_object(
      'gate',s.gate_code,'status',s.status,'summary',s.summary
    ) order by d.sequence),'[]'::jsonb)
    into v_prev_blockers
    from public.whatsmedi_release_gate_state s
    join public.whatsmedi_release_gate_definitions d on d.gate_code=s.gate_code
    where s.environment=p_environment
      and d.sequence<v_gate_seq
      and s.status<>'PASS';

    if jsonb_array_length(v_prev_blockers)>0 then
      raise exception 'Earlier gates must PASS before this gate can PASS'
        using errcode='23514',
              detail=v_prev_blockers::text;
    end if;
  end if;

  if p_gate_code='G8' and p_status='PASS' then
    if p_evidence_class<>'real_pilot'
       or coalesce((p_evidence->>'realUser')::boolean,false) is not true
       or coalesce((p_evidence->>'realProvider')::boolean,false) is not true
       or coalesce((p_evidence->>'verifiedCompletion')::boolean,false) is not true then
      raise exception 'G8 PASS requires real seeker, real provider, and verified completion evidence'
        using errcode='23514';
    end if;
  end if;

  insert into public.whatsmedi_release_gate_evidence(
    environment,gate_code,status,evidence_class,source,reference,summary,evidence,actor_id
  ) values(
    p_environment,p_gate_code,p_status,p_evidence_class,p_source,p_reference,
    p_summary,coalesce(p_evidence,'{}'::jsonb),p_actor
  )
  returning id into v_evidence_id;

  update public.whatsmedi_release_gate_state
  set status=v_effective_status,
      summary=p_summary,
      last_evidence_id=v_evidence_id,
      version=version+1,
      updated_at=now()
  where environment=p_environment and gate_code=p_gate_code;

  select jsonb_build_object(
    'environment',p_environment,
    'gateCode',p_gate_code,
    'status',v_effective_status,
    'evidenceId',v_evidence_id,
    'version',s.version,
    'updatedAt',s.updated_at
  )
  into v_result
  from public.whatsmedi_release_gate_state s
  where s.environment=p_environment and s.gate_code=p_gate_code;

  return v_result;
end;
$$;

revoke execute on function public.whatsmedi_release_gate_record(
  text,text,text,text,text,text,text,jsonb,uuid
) from public, anon, authenticated;
grant execute on function public.whatsmedi_release_gate_record(
  text,text,text,text,text,text,text,jsonb,uuid
) to service_role;

create or replace function public.whatsmedi_release_gate_snapshot(
  p_environment text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_gates jsonb;
  v_launch_ready boolean;
  v_first_blocker jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  if p_environment not in ('local','preview','production') then
    raise exception 'Invalid release environment' using errcode='22023';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'gateCode',s.gate_code,
    'sequence',d.sequence,
    'name',d.name,
    'status',s.status,
    'summary',s.summary,
    'version',s.version,
    'updatedAt',s.updated_at,
    'lastEvidence',case when e.id is null then null else jsonb_build_object(
      'id',e.id,
      'class',e.evidence_class,
      'source',e.source,
      'reference',e.reference,
      'status',e.status,
      'createdAt',e.created_at,
      'evidence',e.evidence
    ) end
  ) order by d.sequence),'[]'::jsonb)
  into v_gates
  from public.whatsmedi_release_gate_state s
  join public.whatsmedi_release_gate_definitions d on d.gate_code=s.gate_code
  left join public.whatsmedi_release_gate_evidence e on e.id=s.last_evidence_id
  where s.environment=p_environment;

  select bool_and(status='PASS')
  into v_launch_ready
  from public.whatsmedi_release_gate_state
  where environment=p_environment;

  select jsonb_build_object(
    'gateCode',s.gate_code,
    'name',d.name,
    'status',s.status,
    'summary',s.summary
  )
  into v_first_blocker
  from public.whatsmedi_release_gate_state s
  join public.whatsmedi_release_gate_definitions d on d.gate_code=s.gate_code
  where s.environment=p_environment and s.status<>'PASS'
  order by d.sequence
  limit 1;

  return jsonb_build_object(
    'environment',p_environment,
    'launchReady',coalesce(v_launch_ready,false),
    'firstBlockingGate',v_first_blocker,
    'gates',v_gates,
    'generatedAt',now()
  );
end;
$$;

revoke execute on function public.whatsmedi_release_gate_snapshot(text)
from public, anon, authenticated;
grant execute on function public.whatsmedi_release_gate_snapshot(text)
to service_role;
