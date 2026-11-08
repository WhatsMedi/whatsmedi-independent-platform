
create table if not exists public.healthos_capability_registry (
  capability_code text primary key,
  domain text not null,
  name text not null,
  canonical_owner text not null default 'Health OS',
  runtime_status text not null check (runtime_status in ('ACTIVE','PARTIAL','DEFERRED','SUPERSEDED')),
  canonical_surface text not null,
  evidence jsonb not null default '{}'::jsonb,
  first_established_on date,
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(evidence)='object')
);

alter table public.healthos_capability_registry enable row level security;

insert into public.healthos_capability_registry(
  capability_code,domain,name,canonical_owner,runtime_status,canonical_surface,evidence,first_established_on
)
values
('PERSON_IDENTITY','IDENTITY_FAMILY_CONSENT','Canonical Person Identity','Health OS','ACTIVE','whatsmedi_persons + person_accounts + seeker bindings',jsonb_build_object('deduplicatedPersonModel',true,'accountMembership',true),'2026-09-16'),
('CONTACT_IDENTITY_MAPPING','IDENTITY_FAMILY_CONSENT','Contact / WhatsApp Identity Mapping','Health OS + WaPilot','ACTIVE','whatsmedi_wacrm_contact_mappings + whatsapp identities',jsonb_build_object('crmNotHealthTruth',true),'2026-09-16'),
('CONSENT_AUTHORIZATION','IDENTITY_FAMILY_CONSENT','Consent / Authorization','Health OS','ACTIVE','whatsmedi_person_authorizations',jsonb_build_object('purpose',true,'expiry',true,'revocation',true,'relationship',true),'2026-09-16'),
('SELF_SUBJECT_BINDING','IDENTITY_FAMILY_CONSENT','Self Subject Binding','Health OS','ACTIVE','whatsmedi_seeker_person_bindings',jsonb_build_object('authenticatedSelf',true),'2026-10-01'),
('FAMILY_RELATIONSHIPS','IDENTITY_FAMILY_CONSENT','Family / Delegated Relationships','Health OS','PARTIAL','person authorizations + CareCircle where applicable',jsonb_build_object('noImplicitDelegation',true,'familyProjectionNeedsExplicitAuthority',true),'2026-09-16'),
('CARE_CIRCLE','IDENTITY_FAMILY_CONSENT','CareCircle / Provider Relationship Network','Health OS + CareNetwork','ACTIVE','whatsmedi_care_circles + memberships + invitations',jsonb_build_object('providerRelationshipNetwork',true),'2026-10-01'),

('HEALTH_ORBIT','HEALTH_ORBIT','Longitudinal Health Orbit','Health OS','ACTIVE','derived unified longitudinal projection',jsonb_build_object('derivedNotManual',true,'timeline',true,'nowNext',true),'2026-09-16'),
('CONDITIONS','HEALTH_ORBIT','Conditions','Health OS','ACTIVE','whatsmedi_health_conditions',jsonb_build_object('provenance',true),'2026-09-16'),
('MEDICATIONS','HEALTH_ORBIT','Medications','Health OS','ACTIVE','whatsmedi_health_medications',jsonb_build_object('provenance',true),'2026-09-16'),
('ALLERGIES','HEALTH_ORBIT','Allergies','Health OS','ACTIVE','whatsmedi_health_allergies',jsonb_build_object('provenance',true),'2026-09-16'),
('OBSERVATIONS','HEALTH_ORBIT','Observations','Health OS','ACTIVE','whatsmedi_health_observations',jsonb_build_object('immutableMeasurementPattern',true,'codedValues',true),'2026-09-16'),
('ENCOUNTERS','HEALTH_ORBIT','Encounters','Health OS','ACTIVE','whatsmedi_health_encounters',jsonb_build_object('longitudinal',true),'2026-09-16'),
('PROCEDURES','HEALTH_ORBIT','Procedures','Health OS','ACTIVE','whatsmedi_health_procedures',jsonb_build_object('longitudinal',true),'2026-10-01'),
('HEALTH_EVENTS','HEALTH_ORBIT','Health Event Timeline','Health OS','ACTIVE','whatsmedi_health_events',jsonb_build_object('immutableEventPattern',true,'sourceReference',true),'2026-09-16'),

('HEALTH_VAULT','HEALTH_VAULT','Health Vault','Health OS','ACTIVE','health documents + versions + pages + scans',jsonb_build_object('privateStorageKeySeparated',true,'scanAttestation',true),'2026-10-01'),
('DOCUMENT_EXTRACTION','HEALTH_VAULT','Document Extraction','Health OS','ACTIVE','document extractions + findings',jsonb_build_object('pageProvenance',true,'subjectMatch',true),'2026-10-01'),
('DOCUMENT_CORRECTIONS','HEALTH_VAULT','Document Corrections','Health OS','ACTIVE','whatsmedi_health_document_corrections',jsonb_build_object('supersession',true,'correctionProvenance',true),'2026-10-01'),

('JOURNEYS','JOURNEYS_NEXT','Care Journeys','Health OS + WaPilot','ACTIVE','whatsmedi_journeys + journey_steps',jsonb_build_object('crmLinked',true,'stateful',true),'2026-09-16'),
('WHATS_MEDI_NEXT','JOURNEYS_NEXT','WhatsMedi Next','Health OS + MedCareGPT','PARTIAL','derived continuity/next projection + policy layer',jsonb_build_object('deterministicProjection',true,'policyRuntimeCurrentProof',false),'2026-09-27'),
('FOLLOW_UPS','JOURNEYS_NEXT','Follow-ups','Health OS + WaPilot','ACTIVE','whatsmedi_follow_ups',jsonb_build_object('scheduled',true,'completion',true),'2026-09-16'),
('OUTCOMES','GOVERNANCE_OUTCOMES','Outcomes','Health OS','ACTIVE','whatsmedi_outcomes',jsonb_build_object('journeyLinked',true,'followupLinked',true),'2026-09-16'),

('PROVIDER_RELATIONSHIPS','PROVIDER_CARENETWORK','Patient / Provider Relationships','Health OS + CareNetwork','ACTIVE','provider requests + appointments + CareCircle',jsonb_build_object('derivedFromVerifiedActions',true),'2026-09-16'),
('PROVIDER_ASSIGNMENT_PROVENANCE','PROVIDER_CARENETWORK','Provider Assignment Provenance','Transaction Engine + Health OS projection','ACTIVE','provider_requests eligibility/recovery provenance',jsonb_build_object('transactionTruthExternal',true),'2026-11-07'),
('MARKETPLACE_CONTEXT','HEALTHCARE_COMMERCE','Marketplace / CareNetwork Context','Transaction Engine + Health OS projection','ACTIVE','marketplace matches + provider requests',jsonb_build_object('healthOsDoesNotOwnTransactionTruth',true),'2026-10-01'),
('APPOINTMENT_CONTEXT','HEALTHCARE_COMMERCE','Appointment Context','Transaction Engine + Health OS projection','ACTIVE','whatsmedi_appointments',jsonb_build_object('projectedIntoHealthContext',true),'2026-09-16'),

('PROVENANCE','GOVERNANCE_OUTCOMES','Source / Verification Provenance','Health OS','ACTIVE','health fact source fields + events + audit',jsonb_build_object('source',true,'sourceReference',true,'verificationStatus',true,'recordedBy',true),'2026-09-16'),
('IDEMPOTENT_INGEST','GOVERNANCE_OUTCOMES','Idempotent Health Ingest','Health OS','ACTIVE','whatsmedi_health_ingests + health_os_record',jsonb_build_object('replaySafe',true,'conflictDetection',true),'2026-09-16'),
('TENANT_ISOLATION','GOVERNANCE_OUTCOMES','Tenant / Person Isolation','Health OS','ACTIVE','account/person composite scope + guards',jsonb_build_object('crossAccountDenied',true),'2026-09-16'),
('AUDIT','GOVERNANCE_OUTCOMES','Health OS Audit','Health OS + WhatsMedi','ACTIVE','whatsmedi_ai_audit + health events',jsonb_build_object('reads',true,'writes',true,'denials',true),'2026-09-16'),

('HEALTH_GRAPH','DERIVED_INTELLIGENCE','HealthGraph','Health OS','ACTIVE','derived relationship graph snapshot',jsonb_build_object('derivedNotManual',true,'authorizationAware',true),'2026-10-27'),
('HEALTH_MAP','DERIVED_INTELLIGENCE','HealthMap','Health OS + Analytics','ACTIVE','privacy-safe operational aggregate snapshot',jsonb_build_object('derivedNotManual',true,'noPersonIds',true,'networkOperational',true),'2026-10-27'),
('HEALTH_PULSE','DERIVED_INTELLIGENCE','HealthPulse','Health OS + Analytics','PARTIAL','derived freshness/activity summary',jsonb_build_object('freshnessAware',true,'manualEntryForbidden',true),'2026-10-27')
on conflict(capability_code) do update set
  domain=excluded.domain,name=excluded.name,canonical_owner=excluded.canonical_owner,
  runtime_status=excluded.runtime_status,canonical_surface=excluded.canonical_surface,
  evidence=excluded.evidence,updated_at=now();

create or replace function public.whatsmedi_health_os_access_guard(
  p_account uuid,
  p_actor uuid,
  p_person uuid,
  p_purpose text,
  p_write boolean
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  perform 1
  from public.whatsmedi_person_accounts
  where account_id=p_account and person_id=p_person and status='active'
  for share;
  if not found then
    raise exception 'Person outside active account' using errcode='42501';
  end if;

  if exists(
    select 1
    from public.whatsmedi_seeker_person_bindings b
    join public.whatsmedi_person_authorizations a
      on a.account_id=b.account_id
     and a.person_id=b.person_id
     and a.actor_type='patient'
     and a.actor_id=b.user_id::text
     and a.relationship='self'
     and a.purpose=p_purpose
     and a.status='active'
     and a.granted_at<=now()
     and (a.expires_at is null or a.expires_at>now())
    where b.account_id=p_account
      and b.user_id=p_actor
      and b.person_id=p_person
      and b.relationship='self'
      and b.status='active'
  ) then
    return 'self';
  end if;

  perform public.whatsmedi_require_permission(
    p_account,p_actor,case when p_write then 'clinical:write' else 'clinical:read' end
  );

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
  if found then
    return 'provider';
  end if;

  raise exception 'Active purpose authority required' using errcode='42501';
end;
$$;

revoke execute on function public.whatsmedi_health_os_access_guard(uuid,uuid,uuid,text,boolean)
from public,anon,authenticated;
grant execute on function public.whatsmedi_health_os_access_guard(uuid,uuid,uuid,text,boolean)
to service_role;

create or replace function public.whatsmedi_health_graph_snapshot(
  p_account uuid,
  p_actor uuid,
  p_person uuid,
  p_purpose text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_access text;
  v_edges jsonb;
begin
  v_access:=public.whatsmedi_health_os_access_guard(
    p_account,p_actor,p_person,p_purpose,false
  );

  select coalesce(jsonb_agg(edge order by edge->>'edgeType',edge->>'targetId'),'[]'::jsonb)
  into v_edges
  from (
    select jsonb_build_object(
      'edgeType','ACCOUNT_MEMBERSHIP',
      'sourceType','person','sourceId',p_person,
      'targetType','account','targetId',pa.account_id,
      'status',pa.status,'provenance','whatsmedi_person_accounts'
    ) edge
    from public.whatsmedi_person_accounts pa
    where pa.account_id=p_account and pa.person_id=p_person

    union all

    select jsonb_build_object(
      'edgeType','AUTHORIZATION',
      'sourceType','person','sourceId',p_person,
      'targetType',a.actor_type,'targetId',a.actor_id,
      'relationship',a.relationship,'purpose',a.purpose,'status',
      case when a.status='active' and a.expires_at is not null and a.expires_at<=now()
           then 'expired' else a.status end,
      'expiresAt',a.expires_at,'provenance','whatsmedi_person_authorizations'
    )
    from public.whatsmedi_person_authorizations a
    where a.account_id=p_account and a.person_id=p_person

    union all

    select jsonb_build_object(
      'edgeType','PROVIDER_RELATIONSHIP',
      'sourceType','person','sourceId',p_person,
      'targetType','provider','targetId',r.provider_id,
      'providerAccountId',r.provider_account_id,
      'requestState',r.state,'requestId',r.id,
      'relationshipStatus',case when r.state in ('accepted','completed') then 'established' else 'operational' end,
      'provenance','whatsmedi_provider_requests'
    )
    from public.whatsmedi_provider_requests r
    where r.account_id=p_account and r.person_id=p_person

    union all

    select jsonb_build_object(
      'edgeType','JOURNEY',
      'sourceType','person','sourceId',p_person,
      'targetType','journey','targetId',j.id,
      'state',j.state,'provenance','whatsmedi_journeys'
    )
    from public.whatsmedi_journeys j
    where j.account_id=p_account and j.person_id=p_person
  ) e;

  return jsonb_build_object(
    'personId',p_person,'accountId',p_account,'accessMode',v_access,
    'edges',v_edges,'generatedAt',now()
  );
end;
$$;

revoke execute on function public.whatsmedi_health_graph_snapshot(uuid,uuid,uuid,text)
from public,anon,authenticated;
grant execute on function public.whatsmedi_health_graph_snapshot(uuid,uuid,uuid,text)
to service_role;

create or replace function public.whatsmedi_health_orbit_snapshot(
  p_account uuid,
  p_actor uuid,
  p_person uuid,
  p_purpose text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_access text;
  v_base jsonb;
  v_vault jsonb;
  v_graph jsonb;
  v_provider_requests jsonb;
  v_now jsonb;
  v_next jsonb;
  v_pulse jsonb;
begin
  v_access:=public.whatsmedi_health_os_access_guard(
    p_account,p_actor,p_person,p_purpose,false
  );

  v_base:=public.whatsmedi_health_os_snapshot(p_account,p_actor,p_person,p_purpose);
  v_vault:=case when p_purpose='care_coordination'
                then public.whatsmedi_health_vault_snapshot(p_account,p_actor,p_person)
                else jsonb_build_object('documents',v_base->'documents') end;
  v_graph:=public.whatsmedi_health_graph_snapshot(p_account,p_actor,p_person,p_purpose);

  select coalesce(jsonb_agg(jsonb_build_object(
    'requestId',r.id,'providerId',r.provider_id,'providerAccountId',r.provider_account_id,
    'state',r.state,'version',r.version,'correlationId',r.correlation_id,
    'eligibilityProvenance',r.eligibility_provenance,
    'recoveryProvenance',r.recovery_provenance,
    'rootRequestId',r.root_request_id,'previousRequestId',r.previous_request_id,
    'rematchSequence',r.rematch_sequence,'createdAt',r.created_at,'updatedAt',r.updated_at
  ) order by r.created_at desc),'[]'::jsonb)
  into v_provider_requests
  from public.whatsmedi_provider_requests r
  where r.account_id=p_account and r.person_id=p_person;

  select jsonb_build_object(
    'activeJourney',(
      select jsonb_build_object('journeyId',j.id,'state',j.state,'updatedAt',j.updated_at)
      from public.whatsmedi_journeys j
      where j.account_id=p_account and j.person_id=p_person and j.state<>'CLOSED'
      order by j.updated_at desc limit 1
    ),
    'activeProviderRequest',(
      select jsonb_build_object('requestId',r.id,'state',r.state,'providerId',r.provider_id,'updatedAt',r.updated_at)
      from public.whatsmedi_provider_requests r
      where r.account_id=p_account and r.person_id=p_person
        and r.state in ('reserved','accepted')
      order by r.updated_at desc limit 1
    ),
    'latestVerifiedEvent',(
      select jsonb_build_object('eventId',e.id,'type',e.event_type,'title',e.title,'occurredAt',e.occurred_at)
      from public.whatsmedi_health_events e
      where e.account_id=p_account and e.person_id=p_person
        and e.verification_status='verified'
      order by e.occurred_at desc,e.id desc limit 1
    )
  )
  into v_now;

  select coalesce(
    (
      select jsonb_build_object(
        'type','FOLLOW_UP',
        'id',f.id,
        'scheduledAt',f.scheduled_at,
        'status',f.status
      )
      from public.whatsmedi_follow_ups f
      where f.account_id=p_account and f.person_id=p_person
        and f.status='scheduled'
      order by f.scheduled_at asc limit 1
    ),
    (
      select jsonb_build_object(
        'type','APPOINTMENT',
        'id',a.id,
        'scheduledAt',a.scheduled_at,
        'status',a.status,
        'providerId',a.provider_id
      )
      from public.whatsmedi_appointments a
      where a.account_id=p_account and a.person_id=p_person
        and a.scheduled_at>=now()
        and a.status in ('scheduled','confirmed')
      order by a.scheduled_at asc limit 1
    ),
    (
      select jsonb_build_object(
        'type','PROVIDER_REQUEST',
        'id',r.id,
        'state',r.state,
        'providerId',r.provider_id
      )
      from public.whatsmedi_provider_requests r
      where r.account_id=p_account and r.person_id=p_person
        and r.state in ('reserved','accepted')
      order by r.updated_at desc limit 1
    ),
    jsonb_build_object('type','NONE')
  )
  into v_next;

  select jsonb_build_object(
    'latestHealthEventAt',(select max(e.occurred_at) from public.whatsmedi_health_events e where e.account_id=p_account and e.person_id=p_person),
    'latestDocumentAt',(select max(d.updated_at) from public.whatsmedi_health_documents d where d.account_id=p_account and d.person_id=p_person),
    'latestProviderActionAt',(select max(r.updated_at) from public.whatsmedi_provider_requests r where r.account_id=p_account and r.person_id=p_person),
    'openFollowUps',(select count(*) from public.whatsmedi_follow_ups f where f.account_id=p_account and f.person_id=p_person and f.status='scheduled'),
    'activeJourneys',(select count(*) from public.whatsmedi_journeys j where j.account_id=p_account and j.person_id=p_person and j.state<>'CLOSED')
  )
  into v_pulse;

  return jsonb_build_object(
    'personId',p_person,'accountId',p_account,'accessMode',v_access,
    'healthOS',v_base,'healthVault',v_vault,'healthGraph',v_graph,
    'providerTransactions',v_provider_requests,
    'whatMattersNow',v_now,'whatsMediNext',v_next,'healthPulse',v_pulse,
    'generatedAt',now()
  );
end;
$$;

revoke execute on function public.whatsmedi_health_orbit_snapshot(uuid,uuid,uuid,text)
from public,anon,authenticated;
grant execute on function public.whatsmedi_health_orbit_snapshot(uuid,uuid,uuid,text)
to service_role;

create or replace function public.whatsmedi_healthmap_operational_snapshot(
  p_account uuid,
  p_actor uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_supply jsonb;
  v_requests jsonb;
  v_events jsonb;
  v_freshness jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  perform public.whatsmedi_require_permission(p_account,p_actor,'operations:read');

  select coalesce(jsonb_agg(jsonb_build_object(
    'location',x.location_code,
    'capability',x.capability_code,
    'deliveryMode',x.delivery_mode,
    'providerCount',x.provider_count,
    'activeServiceCount',x.active_service_count
  ) order by x.location_code,x.capability_code,x.delivery_mode),'[]'::jsonb)
  into v_supply
  from (
    select s.location_code,s.capability_code,s.delivery_mode,
           count(distinct s.provider_id) provider_count,
           count(*) filter(where s.active) active_service_count
    from public.whatsmedi_services s
    join public.whatsmedi_providers p on p.id=s.provider_id and p.account_id=s.account_id
    where s.account_id=p_account
    group by s.location_code,s.capability_code,s.delivery_mode
  ) x;

  select coalesce(jsonb_agg(jsonb_build_object(
    'state',x.state,'count',x.cnt
  ) order by x.state),'[]'::jsonb)
  into v_requests
  from (
    select state,count(*) cnt
    from public.whatsmedi_provider_requests
    where provider_account_id=p_account
    group by state
  ) x;

  select coalesce(jsonb_agg(jsonb_build_object(
    'eventType',x.event_type,'count',x.cnt,'latestAt',x.latest_at
  ) order by x.event_type),'[]'::jsonb)
  into v_events
  from (
    select event_type,count(*) cnt,max(occurred_at) latest_at
    from public.whatsmedi_health_events
    where account_id=p_account
    group by event_type
  ) x;

  select jsonb_build_object(
    'latestHealthEventAt',(select max(occurred_at) from public.whatsmedi_health_events where account_id=p_account),
    'latestProviderRequestAt',(select max(updated_at) from public.whatsmedi_provider_requests where provider_account_id=p_account),
    'latestServiceCreatedAt',(select max(created_at) from public.whatsmedi_supply_slots where account_id=p_account)
  )
  into v_freshness;

  return jsonb_build_object(
    'accountId',p_account,
    'privacyMode','aggregate_only',
    'containsPersonIds',false,
    'supply',v_supply,
    'providerRequestStates',v_requests,
    'healthEventTypes',v_events,
    'freshness',v_freshness,
    'generatedAt',now()
  );
end;
$$;

revoke execute on function public.whatsmedi_healthmap_operational_snapshot(uuid,uuid)
from public,anon,authenticated;
grant execute on function public.whatsmedi_healthmap_operational_snapshot(uuid,uuid)
to service_role;

create or replace function public.whatsmedi_health_os_unified_snapshot(
  p_account uuid,
  p_actor uuid,
  p_person uuid,
  p_purpose text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_orbit jsonb;
  v_caps jsonb;
begin
  v_orbit:=public.whatsmedi_health_orbit_snapshot(
    p_account,p_actor,p_person,p_purpose
  );

  select coalesce(jsonb_agg(jsonb_build_object(
    'code',capability_code,'domain',domain,'name',name,
    'owner',canonical_owner,'runtimeStatus',runtime_status,
    'canonicalSurface',canonical_surface,'evidence',evidence
  ) order by domain,capability_code),'[]'::jsonb)
  into v_caps
  from public.healthos_capability_registry;

  return jsonb_build_object(
    'constitutionalBoundary',jsonb_build_object(
      'healthcareIdentityOwner','Health OS',
      'consentOwner','Health OS',
      'longitudinalStateOwner','Health OS',
      'documentVaultOwner','Health OS',
      'transactionTruthOwner','Transaction Engine',
      'crmTruthOwner','WaPilot/CRM',
      'aiSuggestionOwner','MedCareGPT_non_authoritative',
      'healthMapDerivedNotManual',true,
      'healthGraphDerivedNotManual',true
    ),
    'orbit',v_orbit,
    'capabilities',v_caps,
    'generatedAt',now()
  );
end;
$$;

revoke execute on function public.whatsmedi_health_os_unified_snapshot(uuid,uuid,uuid,text)
from public,anon,authenticated;
grant execute on function public.whatsmedi_health_os_unified_snapshot(uuid,uuid,uuid,text)
to service_role;
