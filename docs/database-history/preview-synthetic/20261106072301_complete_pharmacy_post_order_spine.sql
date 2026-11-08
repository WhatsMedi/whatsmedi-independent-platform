
begin;

alter table public.wm_bridge_requests
  add column if not exists fulfilment_stage text,
  add column if not exists fulfilment_evidence jsonb,
  add column if not exists exception_state jsonb,
  add column if not exists payment_reference text,
  add column if not exists payment_confirmed_at timestamptz;

create or replace function public.wm_bridge_confirm_payment(
  p_account uuid,
  p_actor uuid,
  p_request uuid,
  p_method text,
  p_reference text,
  p_event_id uuid,
  p_fingerprint text
) returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare r public.wm_bridge_requests%rowtype;
begin
  if p_actor is distinct from auth.uid() and current_user <> 'service_role' then
    raise exception 'actor_scope_denied' using errcode='42501';
  end if;
  perform public.whatsmedi_require_permission(p_account,p_actor,'operations:write');

  if p_method not in ('COD','EXTERNAL_CONFIRMED') then
    raise exception 'unsupported_payment_confirmation' using errcode='22023';
  end if;
  if nullif(trim(p_reference),'') is null then
    raise exception 'payment_reference_required' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('wm_bridge_payment:'||p_account::text||':'||p_fingerprint,0));

  if exists(select 1 from public.wm_bridge_events where account_id=p_account and fingerprint=p_fingerprint) then
    select * into r from public.wm_bridge_requests where id=p_request and account_id=p_account;
    return jsonb_build_object(
      'requestId',r.id,'state',r.state,'sequence',r.sequence,
      'paymentState',r.payment_state,'replayed',true
    );
  end if;

  update public.wm_bridge_requests
  set payment_state=case when p_method='COD' then 'COD_CONFIRMED' else 'EXTERNAL_CONFIRMED' end,
      payment_reference=p_reference,
      payment_confirmed_at=now(),
      sequence=sequence+1,
      updated_at=now()
  where id=p_request and account_id=p_account
    and state='ORDERED'
    and payment_state='EXTERNAL_CONFIRMATION_REQUIRED'
  returning * into r;

  if r.id is null then
    raise exception 'payment_confirmation_not_allowed' using errcode='42501';
  end if;

  insert into public.wm_bridge_events(event_id,account_id,request_id,actor_id,action,fingerprint,payload)
  values(
    p_event_id,p_account,p_request,p_actor,'PAYMENT_CONFIRMED',p_fingerprint,
    jsonb_build_object('method',p_method,'reference',p_reference)
  );

  return jsonb_build_object(
    'requestId',r.id,'state',r.state,'sequence',r.sequence,
    'paymentState',r.payment_state,'replayed',false
  );
end $$;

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

  v_current_rank:=case r.fulfilment_stage
    when null then 0
    when 'PICKING' then 1
    when 'PHARMACIST_FINAL_CHECK' then 2
    when 'INVOICED' then 3
    when 'PACKED' then 4
    when 'READY_FOR_DISPATCH' then 5
    when 'DISPATCHED' then 6
    when 'OUT_FOR_DELIVERY' then 7
    when 'DELIVERED' then 8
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

create or replace function public.wm_bridge_provider_exception(
  p_account uuid,
  p_actor uuid,
  p_request uuid,
  p_code text,
  p_reason text,
  p_recoverable boolean,
  p_event_id uuid,
  p_fingerprint text
) returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare r public.wm_bridge_requests%rowtype;
begin
  if p_actor is distinct from auth.uid() and current_user <> 'service_role' then
    raise exception 'actor_scope_denied' using errcode='42501';
  end if;
  perform public.whatsmedi_require_permission(p_account,p_actor,'operations:write');

  if p_code not in (
    'OUT_OF_STOCK','RX_CLARIFICATION','PAYMENT_FAILED',
    'DELIVERY_FAILED','RTS','RETURNED','SUPPORT_HOLD','CANCELLED'
  ) or nullif(trim(p_reason),'') is null then
    raise exception 'invalid_exception' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('wm_bridge_exception:'||p_account::text||':'||p_fingerprint,0));

  if exists(select 1 from public.wm_bridge_events where account_id=p_account and fingerprint=p_fingerprint) then
    select * into r from public.wm_bridge_requests where id=p_request and account_id=p_account;
    return jsonb_build_object(
      'requestId',r.id,'state',r.state,'sequence',r.sequence,
      'exception',r.exception_state,'replayed',true
    );
  end if;

  update public.wm_bridge_requests
  set state=case when p_code='CANCELLED' then 'CANCELLED' else 'EXCEPTION' end,
      exception_state=jsonb_build_object(
        'code',p_code,'reason',p_reason,'recoverable',p_recoverable,'at',now()
      ),
      sequence=sequence+1,
      updated_at=now()
  where id=p_request and account_id=p_account
    and state not in ('COMPLETED','CANCELLED')
  returning * into r;

  if r.id is null then
    raise exception 'exception_not_allowed' using errcode='42501';
  end if;

  insert into public.wm_bridge_events(event_id,account_id,request_id,actor_id,action,fingerprint,payload)
  values(
    p_event_id,p_account,p_request,p_actor,'EXCEPTION_'||p_code,p_fingerprint,r.exception_state
  );

  return jsonb_build_object(
    'requestId',r.id,'state',r.state,'sequence',r.sequence,
    'exception',r.exception_state,'replayed',false
  );
end $$;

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
declare r public.wm_bridge_requests%rowtype;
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
    return jsonb_build_object(
      'requestId',r.id,'state',r.state,'sequence',r.sequence,'replayed',true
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

  return jsonb_build_object(
    'requestId',r.id,'state',r.state,'sequence',r.sequence,
    'completedAt',r.completed_at,'replayed',false
  );
end $$;

revoke all on function public.wm_bridge_confirm_payment(uuid,uuid,uuid,text,text,uuid,text),
  public.wm_bridge_provider_fulfilment(uuid,uuid,uuid,text,jsonb,uuid,text),
  public.wm_bridge_provider_exception(uuid,uuid,uuid,text,text,boolean,uuid,text),
  public.wm_bridge_provider_complete(uuid,uuid,uuid,uuid,text,jsonb)
from public,anon,authenticated;

grant execute on function public.wm_bridge_confirm_payment(uuid,uuid,uuid,text,text,uuid,text),
  public.wm_bridge_provider_fulfilment(uuid,uuid,uuid,text,jsonb,uuid,text),
  public.wm_bridge_provider_exception(uuid,uuid,uuid,text,text,boolean,uuid,text),
  public.wm_bridge_provider_complete(uuid,uuid,uuid,uuid,text,jsonb)
to authenticated,service_role;

notify pgrst,'reload schema';
commit;

