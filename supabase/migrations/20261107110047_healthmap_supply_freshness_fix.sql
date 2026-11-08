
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
    'latestSupplySlotStartsAt',(select max(starts_at) from public.whatsmedi_supply_slots where account_id=p_account)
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
