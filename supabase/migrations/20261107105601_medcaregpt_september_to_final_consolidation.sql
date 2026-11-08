
create table if not exists public.medcaregpt_capability_registry (
  capability_code text primary key,
  name text not null,
  domain text not null,
  canonical_owner text not null,
  runtime_status text not null check (runtime_status in ('ACTIVE','PARTIAL','DEFERRED','SUPERSEDED','ARCHIVE_ONLY')),
  canonical_surface text not null,
  evidence jsonb not null default '{}'::jsonb,
  first_established_on date,
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(evidence)='object')
);

alter table public.medcaregpt_capability_registry enable row level security;

insert into public.medcaregpt_capability_registry(
  capability_code,name,domain,canonical_owner,runtime_status,canonical_surface,evidence,first_established_on
)
values
('MODEL_GATEWAY','Model Gateway / Routing','intelligence','MedCareGPT','ACTIVE','whatsmedi_ai_config + application model runtime',
 jsonb_build_object('canonicalConfig','whatsmedi_ai_config','usage','whatsmedi_ai_usage','audit','whatsmedi_ai_audit','legacyAiConfigsCanonical',false),'2026-09-22'),
('USAGE_METERING','Model Usage / Cost Accounting','intelligence','MedCareGPT','ACTIVE','whatsmedi_ai_usage',
 jsonb_build_object('promptTokens',true,'completionTokens',true,'cost',true,'currency',true),'2026-09-22'),
('KNOWLEDGE_RAG','Knowledge / RAG','intelligence','MedCareGPT','ACTIVE','ai_knowledge_documents + ai_knowledge_chunks',
 jsonb_build_object('fts',true,'semantic',true,'tenantScopedByAccount',true),'2026-09-22'),
('IDENTITY_BINDING','Identity Binding','governance','Health OS + MedCareGPT','ACTIVE','profiles + person bindings + account/person membership',
 jsonb_build_object('personBinding',true,'accountScope',true,'providerIdentity',true),'2026-09-16'),
('CONSENT_PURPOSE','Consent / Purpose Enforcement','governance','Health OS','ACTIVE','whatsmedi_person_authorizations + consent guards',
 jsonb_build_object('purposeScoped',true,'revocation',true,'expiry',true),'2026-09-16'),
('HEALTH_CONTEXT','Health Context Adapter','context','Health OS','ACTIVE','whatsmedi_health_os_snapshot',
 jsonb_build_object('longitudinal',true,'provenance',true,'consentAware',true),'2026-09-22'),
('CONTEXT_PROVENANCE','Context Provenance','context','Health OS + Transaction Engine','ACTIVE','Health OS + transaction/read models',
 jsonb_build_object('verifiedFact',true,'transactionFact',true,'userFact',true,'aiInferenceNonAuthoritative',true),'2026-09-22'),
('INTENT_ROUTING','Intent Routing','orchestration','MedCareGPT','PARTIAL','application MedCareGPT router',
 jsonb_build_object('sourceEvidence','historical Gate4','dbRuntimeRegistryOnly',true),'2026-09-22'),
('AGENT_ROUTER','Agent Router','orchestration','MedCareGPT','PARTIAL','application agent control plane',
 jsonb_build_object('sourceEvidence','historical Gate4','dbRuntimeRegistryOnly',true),'2026-09-22'),
('SAFETY_POLICY','Safety / Policy','governance','MedCareGPT + Health OS','PARTIAL','application safety policy + deterministic guards',
 jsonb_build_object('diagnosisGuardExpected',true,'prescribingGuardExpected',true,'emergencyEscalationExpected',true,'promptInjectionTestsExpected',true),'2026-09-22'),
('HUMAN_REVIEW','Human Review / HITL','governance','WhatsMedi','PARTIAL','provider review + controlled human approval surfaces',
 jsonb_build_object('providerReview',true,'credentialReview',true,'pharmacyReview',true),'2026-09-22'),
('ACTION_AUTHORIZATION','Action Authorization','action','Health OS + Transaction Engine','ACTIVE','claim_whatsmedi_action + Gate4/Gate5 guards',
 jsonb_build_object('consentChecked',true,'identityChecked',true,'idempotency',true),'2026-09-22'),
('ACTION_EXECUTOR','Governed Action Executor','action','Transaction Engine','ACTIVE','whatsmedi_action_executions + executor RPCs',
 jsonb_build_object('durableExecution',true,'idempotency',true,'completionSeparated',true),'2026-09-22'),
('PROVIDER_HANDOFF','Provider Handoff','action','WhatsMedi','ACTIVE','whatsmedi_provider_handoffs + provider request/rematch',
 jsonb_build_object('handoff',true,'rematch',true,'providerAuthority',true),'2026-09-22'),
('CRM_AGENT_ACTIONS','AI Agent CRM Actions','continuity','WaPilot/CRM','ACTIVE','whatsmedi_crm_actions + journeys + followups',
 jsonb_build_object('taskCreate',true,'journeyUpdate',true,'followup',true,'escalationPattern',true),'2026-09-27'),
('WHATSAPP_RUNTIME','WhatsApp Runtime','interface','WaPilot/WACRM','PARTIAL','signed inbound + provider outbox + external transport pending',
 jsonb_build_object('signedInbound',true,'durableOutbox',true,'externalTransportConnected',false),'2026-09-22'),
('AUDIT_TRACE','AI / Action Audit','governance','WhatsMedi','ACTIVE','whatsmedi_ai_audit + Health events',
 jsonb_build_object('promptToolDecisionOutcomeAuditPattern',true,'correlationId',true),'2026-09-22'),
('EVALUATION','Evaluation / Safety Eval','governance','MedCareGPT','PARTIAL','historical EvalLab / test packs',
 jsonb_build_object('sourceEvidence','historical Gate4 closed evidence','hostedCurrentProof',false),'2026-09-27'),
('FALLBACK_ROLLBACK','Model Failure / Fallback / Rollback','reliability','MedCareGPT','PARTIAL','application runtime policy',
 jsonb_build_object('requiredBySRS',true,'runtimeCurrentProof',false),'2026-09-22'),
('WHATS_MEDI_NEXT','Next Best Action','orchestration','MedCareGPT + Health OS','PARTIAL','continuity/Next projections + policy layer',
 jsonb_build_object('nextProjection',true,'policyRuntimeCurrentProof',false),'2026-09-27'),
('OUTCOME_LOOP','Outcome / Learning Loop','continuity','Health OS + WaPilot','ACTIVE','outcomes + followups + health events',
 jsonb_build_object('followup',true,'outcome',true,'healthOsProjection',true),'2026-09-27')
on conflict(capability_code) do update set
  name=excluded.name,domain=excluded.domain,canonical_owner=excluded.canonical_owner,
  runtime_status=excluded.runtime_status,canonical_surface=excluded.canonical_surface,
  evidence=excluded.evidence,updated_at=now();

create table if not exists public.medcaregpt_agent_registry (
  agent_code text primary key,
  name text not null,
  category text not null,
  runtime_status text not null check (runtime_status in ('ACTIVE','PARTIAL','DEFERRED')),
  authority_boundary text not null,
  canonical_surface text not null,
  notes jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(notes)='object')
);

alter table public.medcaregpt_agent_registry enable row level security;

insert into public.medcaregpt_agent_registry(
  agent_code,name,category,runtime_status,authority_boundary,canonical_surface,notes
)
values
('SEEKER','Seeker / Patient Agent','seeker','PARTIAL','May interpret, explain, coordinate and propose; cannot fabricate clinical or transaction truth.','MedCareGPT seeker turn + continuity',jsonb_build_object('whatsappPrimary',true)),
('PROVIDER','Provider Agent','provider','PARTIAL','May assist provider operations within provider/account authority.','Provider Workspace + WhatsApp provider runtime',jsonb_build_object('whatsmediOne',true)),
('DOCTOR','Doctor Agent','provider','PARTIAL','Clinician-support only; clinician retains clinical authority.','Doctor/Practice Mode + provider runtime',jsonb_build_object('doctorMode',true)),
('CLINIC','Clinic Agent','provider','PARTIAL','Operational coordination within clinic/provider permissions.','Provider Workspace + Practice Mode',jsonb_build_object()),
('HOSPITAL','Hospital Agent','provider','DEFERRED','Hospital operations only within authorised workflows.','Hospital vertical runtime',jsonb_build_object()),
('PHARMACY','Pharmacy Agent','provider','ACTIVE','No autonomous prescribing; pharmacist/regulatory authority retained.','Pharmacy Network + provider transaction spine',jsonb_build_object('pharmacistReviewRequired',true)),
('DIAGNOSTIC','Diagnostic Agent','provider','PARTIAL','No fabricated diagnostic result; lab/provider authority retained.','Diagnostics vertical + provider spine',jsonb_build_object()),
('CARE_COORDINATION','Care Coordination Agent','coordination','PARTIAL','Coordinates authorised next actions; does not override provider/consent authority.','Journeys + CareNetwork + CRM',jsonb_build_object()),
('NAVIGATION','Navigation Agent','coordination','PARTIAL','May recommend/route; deterministic eligibility governs assignment.','CareNetwork + Marketplace',jsonb_build_object()),
('CRM','CRM Agent','operations','ACTIVE','May create/update CRM work only through governed CRM services.','whatsmedi_crm_actions + journeys + followups',jsonb_build_object('directSqlForbidden',true)),
('OPERATIONS','Operations Agent','operations','PARTIAL','Operational actions only through authorised tools.','Provider/transaction operational RPCs',jsonb_build_object()),
('REVENUE_CYCLE','Revenue Cycle Intelligence','operations','DEFERRED','Coding/claims/preauth support; no unauthorised payer transaction.','Future payer/RCM workflows',jsonb_build_object()),
('PATIENT_ACCESS','Patient Access Intelligence','operations','PARTIAL','Registration/scheduling/referral support within identity and consent boundaries.','Provider onboarding + appointments + referrals',jsonb_build_object()),
('AMBIENT_CLINICAL','Ambient Clinical Intelligence','clinical_support','DEFERRED','Draft/support only; clinician-reviewed documentation required.','Future encounter documentation workflow',jsonb_build_object('clinicianReviewRequired',true)),
('CLINICAL_OPS','Clinical Operations Intelligence','clinical_support','DEFERRED','Care coordination/quality support under provider governance.','Future clinical operations workflows',jsonb_build_object()),
('AGENT_BUILDER','Healthcare Agent Builder','platform','DEFERRED','Custom agents inherit same identity, consent, policy, action and audit controls.','Future governed agent builder',jsonb_build_object('rogueAgentsForbidden',true))
on conflict(agent_code) do update set
  name=excluded.name,category=excluded.category,runtime_status=excluded.runtime_status,
  authority_boundary=excluded.authority_boundary,canonical_surface=excluded.canonical_surface,
  notes=excluded.notes,updated_at=now();

create table if not exists public.medcaregpt_runtime_trace (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  correlation_id text not null,
  person_id uuid,
  actor_id uuid,
  stage text not null check (stage in (
    'IDENTITY','CONSENT','CONTEXT','MODEL','ROUTER','AGENT','SAFETY',
    'AUTHORIZATION','EXECUTION','RESULT','HEALTH_OS','CRM','FOLLOW_UP','AUDIT','EVALUATION'
  )),
  status text not null check (status in ('STARTED','PASS','PARTIAL','BLOCKED','FAIL')),
  source text not null,
  evidence jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (jsonb_typeof(evidence)='object')
);

create index if not exists medcaregpt_runtime_trace_corr_idx
  on public.medcaregpt_runtime_trace(account_id,correlation_id,created_at);

alter table public.medcaregpt_runtime_trace enable row level security;

create or replace function public.medcaregpt_runtime_trace_record(
  p_account uuid,
  p_correlation_id text,
  p_person uuid,
  p_actor uuid,
  p_stage text,
  p_status text,
  p_source text,
  p_evidence jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_id uuid;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  if nullif(trim(p_correlation_id),'') is null
     or nullif(trim(p_source),'') is null
     or jsonb_typeof(coalesce(p_evidence,'{}'::jsonb))<>'object' then
    raise exception 'Invalid MedCareGPT trace evidence' using errcode='22023';
  end if;

  if p_person is not null and not exists(
    select 1 from public.whatsmedi_person_accounts
    where account_id=p_account and person_id=p_person and status='active'
  ) then
    raise exception 'Person outside active account' using errcode='42501';
  end if;

  insert into public.medcaregpt_runtime_trace(
    account_id,correlation_id,person_id,actor_id,stage,status,source,evidence
  )
  values(
    p_account,p_correlation_id,p_person,p_actor,p_stage,p_status,p_source,
    coalesce(p_evidence,'{}'::jsonb)
  )
  returning id into v_id;

  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(
    p_account,p_correlation_id,'medcaregpt.trace.'||lower(p_stage),
    jsonb_build_object('traceId',v_id,'status',p_status,'source',p_source,'personId',p_person,'actorId',p_actor)
  );

  return jsonb_build_object('traceId',v_id,'stage',p_stage,'status',p_status);
end;
$$;

revoke execute on function public.medcaregpt_runtime_trace_record(uuid,text,uuid,uuid,text,text,text,jsonb)
from public,anon,authenticated;
grant execute on function public.medcaregpt_runtime_trace_record(uuid,text,uuid,uuid,text,text,text,jsonb)
to service_role;

create or replace function public.medcaregpt_runtime_snapshot(
  p_account uuid,
  p_actor uuid,
  p_person uuid,
  p_purpose text,
  p_correlation_id text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  cfg jsonb;
  health jsonb;
  usage jsonb;
  audit jsonb;
  crm jsonb;
  actions jsonb;
  knowledge jsonb;
  traces jsonb;
  caps jsonb;
  agents jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  perform public.whatsmedi_health_os_guard(p_account,p_actor,p_person,p_purpose,false);

  select jsonb_build_object(
    'enabled',enabled,'mode',mode,'provider',provider,'model',model,
    'monthlyTokenLimit',monthly_token_limit,'monthlyCostLimit',monthly_cost_limit,
    'hasConfiguredSecret',encrypted_api_key is not null
  )
  into cfg
  from public.whatsmedi_ai_config
  where account_id=p_account;

  health:=public.whatsmedi_health_os_snapshot(p_account,p_actor,p_person,p_purpose);

  select jsonb_build_object(
    'calls',count(*),'promptTokens',coalesce(sum(prompt_tokens),0),
    'completionTokens',coalesce(sum(completion_tokens),0),
    'totalTokens',coalesce(sum(total_tokens),0),
    'estimatedCost',coalesce(sum(estimated_cost),0),
    'currency',case when count(distinct currency)=1 then max(currency) else null end
  )
  into usage
  from public.whatsmedi_ai_usage
  where account_id=p_account
    and (p_correlation_id is null or correlation_id=p_correlation_id);

  select coalesce(jsonb_agg(jsonb_build_object(
    'action',a.action,'provider',a.provider,'mode',a.mode,'model',a.model,
    'createdAt',a.created_at,'metadata',a.metadata
  ) order by a.created_at desc),'[]'::jsonb)
  into audit
  from (
    select * from public.whatsmedi_ai_audit
    where account_id=p_account
      and (p_correlation_id is null or correlation_id=p_correlation_id)
    order by created_at desc
    limit 50
  ) a;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',c.id,'actionType',c.action_type,'title',c.title,'status',c.status,
    'dueAt',c.due_at,'completedAt',c.completed_at,'journeyId',c.journey_id
  ) order by c.created_at desc),'[]'::jsonb)
  into crm
  from (
    select ca.*
    from public.whatsmedi_crm_actions ca
    where ca.account_id=p_account
      and (
        ca.journey_id is null
        or ca.journey_id in (
          select j.id from public.whatsmedi_journeys j
          where j.account_id=p_account and j.person_id=p_person
        )
      )
    order by ca.created_at desc
    limit 50
  ) c;

  select coalesce(jsonb_agg(jsonb_build_object(
    'executionId',e.id,'status',e.status,'correlationId',e.correlation_id,
    'actionId',e.request->>'actionId','inputWorkflow',e.request->'input'->>'workflow',
    'createdAt',e.created_at,'completedAt',e.completed_at
  ) order by e.created_at desc),'[]'::jsonb)
  into actions
  from (
    select *
    from public.whatsmedi_action_executions
    where account_id=p_account and person_id=p_person
      and (p_correlation_id is null or correlation_id=p_correlation_id)
    order by created_at desc
    limit 50
  ) e;

  select jsonb_build_object(
    'documents',(select count(*) from public.ai_knowledge_documents where account_id=p_account),
    'chunks',(select count(*) from public.ai_knowledge_chunks where account_id=p_account),
    'ftsAvailable',true,
    'semanticAvailable',exists(
      select 1 from public.ai_knowledge_chunks where account_id=p_account and embedding is not null
    )
  )
  into knowledge;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at),'[]'::jsonb)
  into traces
  from (
    select * from public.medcaregpt_runtime_trace
    where account_id=p_account
      and (p_correlation_id is null or correlation_id=p_correlation_id)
    order by created_at
    limit 100
  ) t;

  select coalesce(jsonb_agg(jsonb_build_object(
    'code',capability_code,'name',name,'domain',domain,'owner',canonical_owner,
    'runtimeStatus',runtime_status,'canonicalSurface',canonical_surface,'evidence',evidence
  ) order by capability_code),'[]'::jsonb)
  into caps
  from public.medcaregpt_capability_registry;

  select coalesce(jsonb_agg(jsonb_build_object(
    'code',agent_code,'name',name,'category',category,'runtimeStatus',runtime_status,
    'authorityBoundary',authority_boundary,'canonicalSurface',canonical_surface,'notes',notes
  ) order by agent_code),'[]'::jsonb)
  into agents
  from public.medcaregpt_agent_registry;

  return jsonb_build_object(
    'accountId',p_account,'actorId',p_actor,'personId',p_person,
    'purpose',p_purpose,'correlationId',p_correlation_id,
    'constitutionalBoundary',jsonb_build_object(
      'modelIntelligenceOwner','OpenAI/selected models',
      'healthcareIntelligenceOwner','MedCareGPT',
      'relationshipActionOutcomeOwner','WhatsMedi',
      'healthTruthOwner','Health OS',
      'crmTruthOwner','WaPilot/CRM',
      'transactionTruthOwner','Transaction Engine',
      'recommendationNotAuthorization',true,
      'authorizationNotExecution',true,
      'executionNotCompletion',true
    ),
    'modelConfig',cfg,'healthContext',health,'usage',usage,'audit',audit,
    'crmActions',crm,'actionExecutions',actions,'knowledge',knowledge,
    'runtimeTrace',traces,'capabilities',caps,'agents',agents,'generatedAt',now()
  );
end;
$$;

revoke execute on function public.medcaregpt_runtime_snapshot(uuid,uuid,uuid,text,text)
from public,anon,authenticated;
grant execute on function public.medcaregpt_runtime_snapshot(uuid,uuid,uuid,text,text)
to service_role;
