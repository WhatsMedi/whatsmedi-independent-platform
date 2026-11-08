
create or replace function public.wm_bridge_require_provider_request_scope(
  p_account uuid,
  p_actor uuid,
  p_request uuid
) returns void
language plpgsql
set search_path to 'pg_catalog','public','auth','pg_temp'
as $$
declare
  v_role text;
begin
  if p_actor is distinct from auth.uid() and current_user <> 'service_role' then
    raise exception 'actor_scope_denied' using errcode='42501';
  end if;

  select pr.account_role::text into v_role
  from public.profiles pr
  where pr.account_id=p_account and pr.user_id=p_actor
  limit 1;

  if v_role is null then
    raise exception 'operator_scope_denied' using errcode='42501';
  end if;

  if v_role in ('owner','admin') then
    if not exists (
      select 1 from public.wm_bridge_requests r
      where r.id=p_request and r.account_id=p_account
    ) then
      raise exception 'request_unavailable' using errcode='42501';
    end if;
    return;
  end if;

  if not exists (
    select 1
    from public.wm_bridge_requests r
    join public.wm_bridge_bindings b
      on b.id=r.binding_id and b.account_id=r.account_id and b.active
    join public.whatsmedi_providers wp
      on wp.account_id=b.account_id and wp.id=b.provider_id
    where r.id=p_request
      and r.account_id=p_account
      and wp.user_id=p_actor
      and wp.active
      and wp.participation_status='active'
  ) then
    raise exception 'provider_request_scope_denied' using errcode='42501';
  end if;
end $$;

revoke execute on function public.wm_bridge_require_provider_request_scope(uuid,uuid,uuid) from public, anon;
grant execute on function public.wm_bridge_require_provider_request_scope(uuid,uuid,uuid) to authenticated, service_role;

create or replace function public.wm_bridge_review(p_account uuid, p_actor uuid, p_request uuid)
returns jsonb
language plpgsql
set search_path to 'pg_catalog','public','auth','pg_temp'
as $$
declare r public.wm_bridge_requests%rowtype;
begin
  if p_actor is distinct from auth.uid() and current_user <> 'service_role' then
    raise exception 'actor_scope_denied' using errcode='42501';
  end if;
  perform public.whatsmedi_require_permission(p_account,p_actor,'operations:write');
  perform public.wm_bridge_require_provider_request_scope(p_account,p_actor,p_request);

  update public.wm_bridge_requests
  set state=case when state='REQUESTED' then 'REVIEWED' else state end,
      reviewed_by=p_actor,reviewed_at=coalesce(reviewed_at,now()),
      sequence=case when state='REQUESTED' then sequence+1 else sequence end,
      updated_at=now()
  where id=p_request and account_id=p_account
    and state in ('REQUESTED','REVIEWED')
  returning * into r;
  if r.id is null then raise exception 'request_unavailable' using errcode='42501'; end if;
  return jsonb_build_object('requestId',r.id,'state',r.state,'sequence',r.sequence);
end $$;

create or replace function public.wm_bridge_provider_quote(
  p_account uuid, p_actor uuid, p_request uuid, p_reference text, p_version integer,
  p_currency text, p_total_minor bigint, p_expires_at timestamptz, p_event_id uuid, p_fingerprint text
) returns jsonb
language plpgsql
set search_path to 'pg_catalog','public','auth','pg_temp'
as $$
declare r public.wm_bridge_requests%rowtype;
begin
  if p_actor is distinct from auth.uid() and current_user <> 'service_role' then
    raise exception 'actor_scope_denied' using errcode='42501';
  end if;
  perform public.whatsmedi_require_permission(p_account,p_actor,'operations:write');
  perform public.wm_bridge_require_provider_request_scope(p_account,p_actor,p_request);
  if p_currency<>'INR' or p_total_minor<0 or p_version<1 or p_expires_at<=now() then
    raise exception 'invalid_quote' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('wm_bridge_quote:'||p_account::text||':'||p_fingerprint,0));
  if exists(select 1 from public.wm_bridge_events where account_id=p_account and fingerprint=p_fingerprint) then
    select * into r from public.wm_bridge_requests where id=p_request and account_id=p_account;
    return jsonb_build_object('requestId',r.id,'state',r.state,'sequence',r.sequence,'quote',r.quote,'replayed',true);
  end if;
  update public.wm_bridge_requests
  set state='QUOTED',sequence=sequence+1,updated_at=now(),
      quote=jsonb_build_object(
        'reference',p_reference,'version',p_version,'currency',p_currency,
        'totalMinor',p_total_minor,'expiresAt',p_expires_at,'status','SENT'
      )
  where id=p_request and account_id=p_account and state in ('REVIEWED','QUOTED')
  returning * into r;
  if r.id is null then raise exception 'request_not_reviewed' using errcode='42501'; end if;
  insert into public.wm_bridge_events(event_id,account_id,request_id,actor_id,action,fingerprint,payload)
  values(p_event_id,p_account,p_request,p_actor,'QUOTE_SENT',p_fingerprint,r.quote);
  return jsonb_build_object('requestId',r.id,'state',r.state,'sequence',r.sequence,'quote',r.quote,'replayed',false);
end $$;

create or replace function public.wm_bridge_confirm_payment(
  p_account uuid, p_actor uuid, p_request uuid, p_method text, p_reference text,
  p_event_id uuid, p_fingerprint text
) returns jsonb
language plpgsql
set search_path to 'pg_catalog','public','auth','pg_temp'
as $$
declare r public.wm_bridge_requests%rowtype;
begin
  if p_actor is distinct from auth.uid() and current_user <> 'service_role' then
    raise exception 'actor_scope_denied' using errcode='42501';
  end if;
  perform public.whatsmedi_require_permission(p_account,p_actor,'operations:write');
  perform public.wm_bridge_require_provider_request_scope(p_account,p_actor,p_request);
  if p_method not in ('COD','EXTERNAL_CONFIRMED') then
    raise exception 'unsupported_payment_confirmation' using errcode='22023';
  end if;
  if nullif(trim(p_reference),'') is null then
    raise exception 'payment_reference_required' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('wm_bridge_payment:'||p_account::text||':'||p_fingerprint,0));
  if exists(select 1 from public.wm_bridge_events where account_id=p_account and fingerprint=p_fingerprint) then
    select * into r from public.wm_bridge_requests where id=p_request and account_id=p_account;
    return jsonb_build_object('requestId',r.id,'state',r.state,'sequence',r.sequence,'paymentState',r.payment_state,'replayed',true);
  end if;
  update public.wm_bridge_requests
  set payment_state=case when p_method='COD' then 'COD_CONFIRMED' else 'EXTERNAL_CONFIRMED' end,
      payment_reference=p_reference,payment_confirmed_at=now(),sequence=sequence+1,updated_at=now()
  where id=p_request and account_id=p_account and state='ORDERED'
    and payment_state='EXTERNAL_CONFIRMATION_REQUIRED'
  returning * into r;
  if r.id is null then raise exception 'payment_confirmation_not_allowed' using errcode='42501'; end if;
  insert into public.wm_bridge_events(event_id,account_id,request_id,actor_id,action,fingerprint,payload)
  values(p_event_id,p_account,p_request,p_actor,'PAYMENT_CONFIRMED',p_fingerprint,
         jsonb_build_object('method',p_method,'reference',p_reference));
  return jsonb_build_object('requestId',r.id,'state',r.state,'sequence',r.sequence,'paymentState',r.payment_state,'replayed',false);
end $$;

create or replace function public.wm_bridge_provider_fulfilment(
  p_account uuid, p_actor uuid, p_request uuid, p_stage text, p_evidence jsonb,
  p_event_id uuid, p_fingerprint text
) returns jsonb
language plpgsql
set search_path to 'pg_catalog','public','auth','pg_temp'
as $$
declare r public.wm_bridge_requests%rowtype; v_rank integer; v_current_rank integer;
begin
  if p_actor is distinct from auth.uid() and current_user <> 'service_role' then
    raise exception 'actor_scope_denied' using errcode='42501';
  end if;
  perform public.whatsmedi_require_permission(p_account,p_actor,'operations:write');
  perform public.wm_bridge_require_provider_request_scope(p_account,p_actor,p_request);

  v_rank:=case p_stage
    when 'PICKING' then 1 when 'PHARMACIST_FINAL_CHECK' then 2 when 'INVOICED' then 3
    when 'PACKED' then 4 when 'READY_FOR_DISPATCH' then 5 when 'DISPATCHED' then 6
    when 'OUT_FOR_DELIVERY' then 7 when 'DELIVERED' then 8 else null end;
  if v_rank is null then raise exception 'invalid_fulfilment_stage' using errcode='22023'; end if;

  perform pg_advisory_xact_lock(hashtextextended('wm_bridge_fulfilment:'||p_account::text||':'||p_fingerprint,0));
  if exists(select 1 from public.wm_bridge_events where account_id=p_account and fingerprint=p_fingerprint) then
    select * into r from public.wm_bridge_requests where id=p_request and account_id=p_account;
    return jsonb_build_object('requestId',r.id,'state',r.state,'sequence',r.sequence,'fulfilmentStage',r.fulfilment_stage,'replayed',true);
  end if;

  select * into r from public.wm_bridge_requests where id=p_request and account_id=p_account for update;
  if r.id is null then raise exception 'request_unavailable' using errcode='42501'; end if;
  if r.state not in ('ORDERED','FULFILMENT') then raise exception 'fulfilment_not_allowed' using errcode='42501'; end if;
  if r.payment_state not in ('COD_CONFIRMED','EXTERNAL_CONFIRMED') then
    raise exception 'payment_confirmation_required' using errcode='42501';
  end if;

  v_current_rank:=case
    when r.fulfilment_stage is null then 0 when r.fulfilment_stage='PICKING' then 1
    when r.fulfilment_stage='PHARMACIST_FINAL_CHECK' then 2 when r.fulfilment_stage='INVOICED' then 3
    when r.fulfilment_stage='PACKED' then 4 when r.fulfilment_stage='READY_FOR_DISPATCH' then 5
    when r.fulfilment_stage='DISPATCHED' then 6 when r.fulfilment_stage='OUT_FOR_DELIVERY' then 7
    when r.fulfilment_stage='DELIVERED' then 8 else -1 end;

  if v_rank <> v_current_rank + 1 then
    raise exception 'fulfilment_stage_out_of_order' using errcode='42501';
  end if;
  if p_stage in ('PHARMACIST_FINAL_CHECK','INVOICED','DISPATCHED','DELIVERED')
     and (p_evidence is null or p_evidence='{}'::jsonb) then
    raise exception 'fulfilment_evidence_required' using errcode='22023';
  end if;

  update public.wm_bridge_requests
  set state='FULFILMENT',fulfilment_stage=p_stage,
      fulfilment_evidence=coalesce(fulfilment_evidence,'{}'::jsonb) ||
        jsonb_build_object(p_stage,jsonb_build_object('at',now(),'evidence',coalesce(p_evidence,'{}'::jsonb))),
      exception_state=null,sequence=sequence+1,updated_at=now()
  where id=p_request returning * into r;

  insert into public.wm_bridge_events(event_id,account_id,request_id,actor_id,action,fingerprint,payload)
  values(p_event_id,p_account,p_request,p_actor,'FULFILMENT_'||p_stage,p_fingerprint,coalesce(p_evidence,'{}'::jsonb));

  return jsonb_build_object('requestId',r.id,'state',r.state,'sequence',r.sequence,'fulfilmentStage',r.fulfilment_stage,'replayed',false);
end $$;

create or replace function public.wm_bridge_provider_exception(
  p_account uuid, p_actor uuid, p_request uuid, p_code text, p_reason text, p_recoverable boolean,
  p_event_id uuid, p_fingerprint text
) returns jsonb
language plpgsql
set search_path to 'pg_catalog','public','auth','pg_temp'
as $$
declare r public.wm_bridge_requests%rowtype;
begin
  if p_actor is distinct from auth.uid() and current_user <> 'service_role' then
    raise exception 'actor_scope_denied' using errcode='42501';
  end if;
  perform public.whatsmedi_require_permission(p_account,p_actor,'operations:write');
  perform public.wm_bridge_require_provider_request_scope(p_account,p_actor,p_request);
  if nullif(trim(p_code),'') is null or nullif(trim(p_reason),'') is null then
    raise exception 'exception_details_required' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('wm_bridge_exception:'||p_account::text||':'||p_fingerprint,0));
  if exists(select 1 from public.wm_bridge_events where account_id=p_account and fingerprint=p_fingerprint) then
    select * into r from public.wm_bridge_requests where id=p_request and account_id=p_account;
    return jsonb_build_object('requestId',r.id,'state',r.state,'sequence',r.sequence,'exception',r.exception_state,'replayed',true);
  end if;
  update public.wm_bridge_requests
  set exception_state=jsonb_build_object('code',p_code,'reason',p_reason,'recoverable',p_recoverable,'at',now()),
      sequence=sequence+1,updated_at=now()
  where id=p_request and account_id=p_account and state in ('REQUESTED','REVIEWED','QUOTED','ORDERED','FULFILMENT')
  returning * into r;
  if r.id is null then raise exception 'exception_not_allowed' using errcode='42501'; end if;
  insert into public.wm_bridge_events(event_id,account_id,request_id,actor_id,action,fingerprint,payload)
  values(p_event_id,p_account,p_request,p_actor,'EXCEPTION_RECORDED',p_fingerprint,r.exception_state);
  return jsonb_build_object('requestId',r.id,'state',r.state,'sequence',r.sequence,'exception',r.exception_state,'replayed',false);
end $$;

create or replace function public.wm_bridge_provider_complete(
  p_account uuid, p_actor uuid, p_request uuid, p_event_id uuid, p_fingerprint text, p_evidence jsonb
) returns jsonb
language plpgsql
set search_path to 'pg_catalog','public','auth','pg_temp'
as $$
declare r public.wm_bridge_requests%rowtype; projection jsonb;
begin
  if p_actor is distinct from auth.uid() and current_user <> 'service_role' then
    raise exception 'actor_scope_denied' using errcode='42501';
  end if;
  perform public.whatsmedi_require_permission(p_account,p_actor,'operations:write');
  perform public.wm_bridge_require_provider_request_scope(p_account,p_actor,p_request);
  if p_evidence is null or p_evidence='{}'::jsonb then
    raise exception 'completion_evidence_required' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('wm_bridge_complete:'||p_account::text||':'||p_fingerprint,0));
  if exists(select 1 from public.wm_bridge_events where account_id=p_account and fingerprint=p_fingerprint) then
    select * into r from public.wm_bridge_requests where id=p_request and account_id=p_account;
    projection:=public.wm_bridge_project_completion(p_account,p_actor,p_request);
    return jsonb_build_object('requestId',r.id,'state',r.state,'sequence',r.sequence,'projection',projection,'replayed',true);
  end if;
  update public.wm_bridge_requests
  set state='COMPLETED',completed_at=now(),sequence=sequence+1,updated_at=now()
  where id=p_request and account_id=p_account and state='FULFILMENT'
    and fulfilment_stage='DELIVERED' and payment_state in ('COD_CONFIRMED','EXTERNAL_CONFIRMED')
  returning * into r;
  if r.id is null then raise exception 'completion_not_allowed' using errcode='42501'; end if;
  insert into public.wm_bridge_events(event_id,account_id,request_id,actor_id,action,fingerprint,payload)
  values(p_event_id,p_account,p_request,p_actor,'COMPLETED',p_fingerprint,p_evidence);
  projection:=public.wm_bridge_project_completion(p_account,p_actor,p_request);
  return jsonb_build_object('requestId',r.id,'state',r.state,'sequence',r.sequence,'completedAt',r.completed_at,'projection',projection,'replayed',false);
end $$;

