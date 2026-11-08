
begin;

alter table public.whatsmedi_value_events
  drop constraint if exists whatsmedi_value_events_check,
  drop constraint if exists whatsmedi_value_events_check1;

alter table public.whatsmedi_value_events
  add constraint whatsmedi_value_events_value_currency_chk
  check (
    (value is null and currency is null)
    or (
      event_type in ('transaction.completed','revenue.influenced')
      and value is not null
      and value >= 0
      and currency='INR'
    )
  ),
  add constraint whatsmedi_value_events_attribution_event_chk
  check (
    (attribution_method='platform_message' and event_type='communication.sent')
    or (
      attribution_method='recorded_activity'
      and event_type in (
        'appointment.created','appointment.completed',
        'followup.created','followup.completed',
        'transaction.completed','revenue.influenced'
      )
    )
  );

create table if not exists public.wm_bridge_completion_projection (
  request_id uuid primary key references public.wm_bridge_requests(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete cascade,
  health_event_id uuid not null unique references public.whatsmedi_health_events(id) on delete cascade,
  value_event_id uuid not null unique references public.whatsmedi_value_events(id) on delete cascade,
  outcome_id uuid not null unique references public.whatsmedi_outcomes(id) on delete cascade,
  crm_action_id uuid not null unique references public.whatsmedi_crm_actions(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.wm_bridge_completion_projection enable row level security;
revoke all on public.wm_bridge_completion_projection from public,anon,authenticated;
grant select,insert,update,delete on public.wm_bridge_completion_projection to service_role;

drop policy if exists wm_bridge_completion_projection_no_direct_client
  on public.wm_bridge_completion_projection;
create policy wm_bridge_completion_projection_no_direct_client
on public.wm_bridge_completion_projection for all to authenticated
using(false) with check(false);

create or replace function public.wm_bridge_project_completion(
  p_account uuid,
  p_actor uuid,
  p_request uuid
) returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare
  r public.wm_bridge_requests%rowtype;
  b public.wm_bridge_bindings%rowtype;
  existing public.wm_bridge_completion_projection%rowtype;
  organisation uuid;
  health_event uuid;
  value_event uuid;
  outcome uuid;
  crm_action uuid;
  total_minor bigint;
  currency text;
  result jsonb;
begin
  if p_actor is distinct from auth.uid() and current_user <> 'service_role' then
    raise exception 'actor_scope_denied' using errcode='42501';
  end if;
  perform public.whatsmedi_require_permission(p_account,p_actor,'operations:write');

  perform pg_advisory_xact_lock(hashtextextended('wm_bridge_projection:'||p_account::text||':'||p_request::text,0));

  select * into existing
  from public.wm_bridge_completion_projection
  where request_id=p_request and account_id=p_account;

  if existing.request_id is not null then
    return jsonb_build_object(
      'requestId',p_request,
      'healthEventId',existing.health_event_id,
      'valueEventId',existing.value_event_id,
      'outcomeId',existing.outcome_id,
      'crmActionId',existing.crm_action_id,
      'replayed',true
    );
  end if;

  select * into r
  from public.wm_bridge_requests
  where id=p_request and account_id=p_account
  for update;

  if r.id is null or r.state<>'COMPLETED' or r.fulfilment_stage<>'DELIVERED' then
    raise exception 'completed_delivered_request_required' using errcode='42501';
  end if;

  select * into b
  from public.wm_bridge_bindings
  where id=r.binding_id and account_id=p_account;

  if b.id is null then
    raise exception 'binding_required' using errcode='42501';
  end if;

  select o.id into organisation
  from public.whatsmedi_organisations o
  where o.account_id=p_account
  limit 1;

  if organisation is null then
    raise exception 'organisation_required' using errcode='42501';
  end if;

  total_minor:=coalesce((r.accepted_quote->>'totalMinor')::bigint,(r.quote->>'totalMinor')::bigint);
  currency:=coalesce(r.accepted_quote->>'currency',r.quote->>'currency');

  if total_minor is null or total_minor<0 or currency<>'INR' then
    raise exception 'accepted_quote_value_required' using errcode='22023';
  end if;

  insert into public.whatsmedi_health_events(
    account_id,person_id,event_type,title,description,metadata,
    source,source_reference,verification_status,occurred_at,recorded_by
  )
  values(
    p_account,r.person_id,'pharmacy.transaction.completed',
    'Pharmacy transaction completed',
    'Verified pharmacy fulfilment reached delivered and completed state.',
    jsonb_build_object(
      'requestId',r.id,
      'providerId',b.provider_id,
      'serviceId',b.service_id,
      'paymentState',r.payment_state,
      'fulfilmentStage',r.fulfilment_stage,
      'externalConfirmation',true,
      'quoteReference',coalesce(r.accepted_quote->>'reference',r.quote->>'reference')
    ),
    'system_recorded',
    'pharmacy:'||r.id::text||':completed',
    'verified',
    coalesce(r.completed_at,now()),
    p_actor
  )
  returning id into health_event;

  insert into public.whatsmedi_value_events(
    account_id,organisation_id,provider_id,person_id,journey_id,
    operational_event_id,event_type,source,occurred_at,actor_id,
    correlation_id,attribution_method,value,currency,evidence
  )
  values(
    p_account,organisation,b.provider_id,r.person_id,null,
    health_event,'transaction.completed','pharmacy_bridge',
    coalesce(r.completed_at,now()),p_actor,
    'pharmacy:'||r.id::text,
    'recorded_activity',
    total_minor::numeric/100,'INR',
    jsonb_build_object(
      'requestId',r.id,
      'quoteReference',coalesce(r.accepted_quote->>'reference',r.quote->>'reference'),
      'paymentState',r.payment_state,
      'fulfilmentStage',r.fulfilment_stage,
      'externalConfirmation',true
    )
  )
  returning id into value_event;

  insert into public.whatsmedi_outcomes(
    account_id,contact_id,person_id,outcome_type,result,status,occurred_at,metadata
  )
  values(
    p_account,r.customer_id,r.person_id,
    'pharmacy_fulfilment',
    'completed',
    'recorded',
    coalesce(r.completed_at,now()),
    jsonb_build_object(
      'requestId',r.id,
      'providerId',b.provider_id,
      'serviceId',b.service_id,
      'deliveryVerified',true,
      'paymentState',r.payment_state,
      'source','pharmacy_bridge'
    )
  )
  returning id into outcome;

  insert into public.whatsmedi_crm_actions(
    account_id,contact_id,action_type,title,status,due_at,metadata,owner_user_id
  )
  values(
    p_account,r.customer_id,
    'pharmacy_retention_review',
    'Review refill or reorder eligibility after completed pharmacy order',
    'open',
    null,
    jsonb_build_object(
      'requestId',r.id,
      'providerId',b.provider_id,
      'personId',r.person_id,
      'doesNotAuthorizeRefill',true,
      'requiresFreshNeed',true,
      'requiresFreshQuote',true,
      'requiresPharmacistReview',true
    ),
    p_actor
  )
  returning id into crm_action;

  insert into public.wm_bridge_completion_projection(
    request_id,account_id,health_event_id,value_event_id,outcome_id,crm_action_id
  )
  values(r.id,p_account,health_event,value_event,outcome,crm_action);

  result:=jsonb_build_object(
    'requestId',r.id,
    'healthEventId',health_event,
    'valueEventId',value_event,
    'outcomeId',outcome,
    'crmActionId',crm_action,
    'transactionValue',total_minor::numeric/100,
    'currency','INR',
    'replayed',false
  );

  return result;
end $$;

revoke all on function public.wm_bridge_project_completion(uuid,uuid,uuid)
from public,anon,authenticated;
grant execute on function public.wm_bridge_project_completion(uuid,uuid,uuid)
to authenticated,service_role;

create or replace function public.wm_bridge_provider_complete(
  p_account uuid,
  p_actor uuid,
  p_request uuid,
  p_event_id uuid,
  p_fingerprint text,
  p_evidence jsonb
) returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare
  r public.wm_bridge_requests%rowtype;
  projection jsonb;
begin
  if p_actor is distinct from auth.uid() and current_user <> 'service_role' then
    raise exception 'actor_scope_denied' using errcode='42501';
  end if;
  perform public.whatsmedi_require_permission(p_account,p_actor,'operations:write');

  if p_evidence is null or p_evidence='{}'::jsonb then
    raise exception 'completion_evidence_required' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('wm_bridge_complete:'||p_account::text||':'||p_fingerprint,0));

  if exists(select 1 from public.wm_bridge_events where account_id=p_account and fingerprint=p_fingerprint) then
    select * into r from public.wm_bridge_requests where id=p_request and account_id=p_account;
    projection:=public.wm_bridge_project_completion(p_account,p_actor,p_request);
    return jsonb_build_object(
      'requestId',r.id,'state',r.state,'sequence',r.sequence,
      'projection',projection,'replayed',true
    );
  end if;

  update public.wm_bridge_requests
  set state='COMPLETED',
      completed_at=now(),
      sequence=sequence+1,
      updated_at=now()
  where id=p_request and account_id=p_account
    and state='FULFILMENT'
    and fulfilment_stage='DELIVERED'
    and payment_state in ('COD_CONFIRMED','EXTERNAL_CONFIRMED')
  returning * into r;

  if r.id is null then
    raise exception 'completion_not_allowed' using errcode='42501';
  end if;

  insert into public.wm_bridge_events(event_id,account_id,request_id,actor_id,action,fingerprint,payload)
  values(p_event_id,p_account,p_request,p_actor,'COMPLETED',p_fingerprint,p_evidence);

  projection:=public.wm_bridge_project_completion(p_account,p_actor,p_request);

  return jsonb_build_object(
    'requestId',r.id,'state',r.state,'sequence',r.sequence,
    'completedAt',r.completed_at,'projection',projection,'replayed',false
  );
end $$;

revoke all on function public.wm_bridge_provider_complete(uuid,uuid,uuid,uuid,text,jsonb)
from public,anon,authenticated;
grant execute on function public.wm_bridge_provider_complete(uuid,uuid,uuid,uuid,text,jsonb)
to authenticated,service_role;

notify pgrst,'reload schema';
commit;

