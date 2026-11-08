
begin;
create or replace function public.wm_bridge_provider_fulfilment(
  p_account uuid,
  p_actor uuid,
  p_request uuid,
  p_stage text,
  p_evidence jsonb,
  p_event_id uuid,
  p_fingerprint text
) returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare
  r public.wm_bridge_requests%rowtype;
  v_rank integer;
  v_current_rank integer;
begin
  if p_actor is distinct from auth.uid() and current_user <> 'service_role' then
    raise exception 'actor_scope_denied' using errcode='42501';
  end if;
  perform public.whatsmedi_require_permission(p_account,p_actor,'operations:write');

  v_rank:=case p_stage
    when 'PICKING' then 1
    when 'PHARMACIST_FINAL_CHECK' then 2
    when 'INVOICED' then 3
    when 'PACKED' then 4
    when 'READY_FOR_DISPATCH' then 5
    when 'DISPATCHED' then 6
    when 'OUT_FOR_DELIVERY' then 7
    when 'DELIVERED' then 8
    else null end;

  if v_rank is null then
    raise exception 'invalid_fulfilment_stage' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('wm_bridge_fulfilment:'||p_account::text||':'||p_fingerprint,0));

  if exists(select 1 from public.wm_bridge_events where account_id=p_account and fingerprint=p_fingerprint) then
    select * into r from public.wm_bridge_requests where id=p_request and account_id=p_account;
    return jsonb_build_object(
      'requestId',r.id,'state',r.state,'sequence',r.sequence,
      'fulfilmentStage',r.fulfilment_stage,'replayed',true
    );
  end if;

  select * into r
  from public.wm_bridge_requests
  where id=p_request and account_id=p_account
  for update;

  if r.id is null then
    raise exception 'request_unavailable' using errcode='42501';
  end if;

  if r.state not in ('ORDERED','FULFILMENT') then
    raise exception 'fulfilment_not_allowed' using errcode='42501';
  end if;

  if r.payment_state not in ('COD_CONFIRMED','EXTERNAL_CONFIRMED') then
    raise exception 'payment_confirmation_required' using errcode='42501';
  end if;

  v_current_rank:=case
    when r.fulfilment_stage is null then 0
    when r.fulfilment_stage='PICKING' then 1
    when r.fulfilment_stage='PHARMACIST_FINAL_CHECK' then 2
    when r.fulfilment_stage='INVOICED' then 3
    when r.fulfilment_stage='PACKED' then 4
    when r.fulfilment_stage='READY_FOR_DISPATCH' then 5
    when r.fulfilment_stage='DISPATCHED' then 6
    when r.fulfilment_stage='OUT_FOR_DELIVERY' then 7
    when r.fulfilment_stage='DELIVERED' then 8
    else -1 end;

  if v_rank <> v_current_rank + 1 then
    raise exception 'fulfilment_stage_out_of_order' using errcode='42501';
  end if;

  if p_stage in ('PHARMACIST_FINAL_CHECK','INVOICED','DISPATCHED','DELIVERED')
     and (p_evidence is null or p_evidence='{}'::jsonb) then
    raise exception 'fulfilment_evidence_required' using errcode='22023';
  end if;

  update public.wm_bridge_requests
  set state='FULFILMENT',
      fulfilment_stage=p_stage,
      fulfilment_evidence=coalesce(fulfilment_evidence,'{}'::jsonb) ||
        jsonb_build_object(p_stage,jsonb_build_object('at',now(),'evidence',coalesce(p_evidence,'{}'::jsonb))),
      exception_state=null,
      sequence=sequence+1,
      updated_at=now()
  where id=p_request
  returning * into r;

  insert into public.wm_bridge_events(event_id,account_id,request_id,actor_id,action,fingerprint,payload)
  values(
    p_event_id,p_account,p_request,p_actor,'FULFILMENT_'||p_stage,p_fingerprint,
    coalesce(p_evidence,'{}'::jsonb)
  );

  return jsonb_build_object(
    'requestId',r.id,'state',r.state,'sequence',r.sequence,
    'fulfilmentStage',r.fulfilment_stage,'replayed',false
  );
end $$;

revoke all on function public.wm_bridge_provider_fulfilment(uuid,uuid,uuid,text,jsonb,uuid,text)
from public,anon,authenticated;
grant execute on function public.wm_bridge_provider_fulfilment(uuid,uuid,uuid,text,jsonb,uuid,text)
to authenticated,service_role;

notify pgrst,'reload schema';
commit;

