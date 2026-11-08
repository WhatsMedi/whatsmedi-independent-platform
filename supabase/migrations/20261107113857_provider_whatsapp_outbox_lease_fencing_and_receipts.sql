-- Upgrade the existing canonical outbox; no second queue or CRM.
alter table public.whatsmedi_provider_whatsapp_outbox
  add column if not exists lease_token uuid,
  add column if not exists lease_owner text,
  add column if not exists lease_expires_at timestamptz,
  add column if not exists dispatch_started_at timestamptz,
  add column if not exists attempt_count integer not null default 0 check(attempt_count>=0),
  add column if not exists next_attempt_at timestamptz not null default now(),
  add column if not exists transport_state text not null default 'READY'
    check(transport_state in ('READY','CLAIMED','DISPATCHING','ACCEPTED','DELIVERED','READ',
      'RETRY_WAIT','UNKNOWN','DEAD_LETTER','FAILED','CANCELLED')),
  add column if not exists transport_reference text,
  add column if not exists transport_error_code text,
  add column if not exists delivered_at timestamptz,
  add column if not exists read_at timestamptz;

-- Preserve any earlier accepted sends; historical invalid refs remain visible.
update public.whatsmedi_provider_whatsapp_outbox
set transport_state=case status when 'SENT' then 'ACCEPTED' when 'FAILED' then 'FAILED'
  when 'CANCELLED' then 'CANCELLED' when 'SENDING' then 'UNKNOWN' else 'READY' end,
  status=case when status='SENDING' then 'FAILED' else status end,
  transport_reference=nullif(payload->>'transportReference','')
where lease_token is null and transport_state='READY';

create index if not exists whatsmedi_provider_outbox_retry_idx
  on public.whatsmedi_provider_whatsapp_outbox(next_attempt_at,created_at,id)
  where status='QUEUED';
create index if not exists whatsmedi_provider_outbox_reference_idx
  on public.whatsmedi_provider_whatsapp_outbox(account_id,transport_reference)
  where transport_reference is not null;

create table if not exists public.whatsmedi_provider_whatsapp_receipts(
  account_id uuid not null, event_key text not null,
  outbox_id uuid not null references public.whatsmedi_provider_whatsapp_outbox(id),
  transport_reference text not null,
  delivery_status text not null check(delivery_status in ('sent','delivered','read','failed')),
  occurred_at timestamptz not null, recorded_at timestamptz not null default now(),
  primary key(account_id,event_key)
);
alter table public.whatsmedi_provider_whatsapp_receipts enable row level security;
revoke all on public.whatsmedi_provider_whatsapp_receipts from public,anon,authenticated;
grant select,insert on public.whatsmedi_provider_whatsapp_receipts to service_role;

create or replace function public.whatsmedi_provider_whatsapp_outbox_claim_v2(
  p_worker text,p_limit integer default 10,p_lease_seconds integer default 120
) returns jsonb language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$
declare result jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501'; end if;
  if nullif(btrim(p_worker),'') is null or length(p_worker)>128
    or p_limit is null or p_limit not between 1 and 100
    or p_lease_seconds is null or p_lease_seconds not between 30 and 600 then
    raise exception 'Invalid claim parameters' using errcode='22023'; end if;
  -- A claimed item has not crossed the external side-effect boundary and is safe to reclaim.
  with expired as (
    select id from public.whatsmedi_provider_whatsapp_outbox
    where status='SENDING' and transport_state='CLAIMED' and lease_expires_at<now()
    for update skip locked
  ) update public.whatsmedi_provider_whatsapp_outbox o set
    status=case when attempt_count>=5 then 'FAILED' else 'QUEUED' end,
    transport_state=case when attempt_count>=5 then 'DEAD_LETTER' else 'READY' end,
    lease_token=null,lease_owner=null,lease_expires_at=null,
    transport_error_code='CLAIM_EXPIRED',next_attempt_at=now()
  from expired e where o.id=e.id;
  -- Dispatch may already have reached Meta. Quarantine rather than blindly resend.
  with expired as (
    select id from public.whatsmedi_provider_whatsapp_outbox
    where status='SENDING' and transport_state='DISPATCHING' and lease_expires_at<now()
    for update skip locked
  ) update public.whatsmedi_provider_whatsapp_outbox o set
    status='FAILED',transport_state='UNKNOWN',transport_error_code='DISPATCH_OUTCOME_UNKNOWN'
  from expired e where o.id=e.id;
  with candidates as (
    select id from public.whatsmedi_provider_whatsapp_outbox
    where status='QUEUED' and transport_state in ('READY','RETRY_WAIT')
      and next_attempt_at<=now() and attempt_count<5
    order by next_attempt_at,created_at,id for update skip locked limit p_limit
  ), claimed as (
    update public.whatsmedi_provider_whatsapp_outbox o
    set status='SENDING',transport_state='CLAIMED',lease_token=gen_random_uuid(),
      lease_owner=p_worker,lease_expires_at=now()+make_interval(secs=>p_lease_seconds),
      attempt_count=attempt_count+1,dispatch_started_at=null
    from candidates c where o.id=c.id returning o.*
  ) select coalesce(jsonb_agg(jsonb_build_object(
    'outboxId',id,'accountId',account_id,'providerId',provider_id,
    'recipientUserId',recipient_user_id,'requestId',request_id,'eventType',event_type,
    'templateKey',template_key,'payload',payload,'correlationId',correlation_id,
    'leaseToken',lease_token,'leaseExpiresAt',lease_expires_at,'attempt',attempt_count)
    order by created_at,id),'[]'::jsonb) into result from claimed;
  return result;
end $$;

create or replace function public.whatsmedi_provider_whatsapp_outbox_dispatch_v2(
  p_outbox uuid,p_lease_token uuid
) returns jsonb language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$
declare r public.whatsmedi_provider_whatsapp_outbox;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501'; end if;
  select * into strict r from public.whatsmedi_provider_whatsapp_outbox where id=p_outbox for update;
  if p_lease_token is null or r.lease_token is distinct from p_lease_token then
    raise exception 'Stale or foreign lease' using errcode='42501'; end if;
  if r.transport_state='DISPATCHING' then
    return jsonb_build_object('outboxId',r.id,'shouldSend',false,'replayed',true); end if;
  if r.status<>'SENDING' or r.transport_state<>'CLAIMED' or r.lease_expires_at<=now() then
    raise exception 'Active claimed lease required' using errcode='23514'; end if;
  update public.whatsmedi_provider_whatsapp_outbox set transport_state='DISPATCHING',
    dispatch_started_at=now() where id=p_outbox;
  return jsonb_build_object('outboxId',r.id,'shouldSend',true,'replayed',false);
end $$;

create or replace function public.whatsmedi_provider_whatsapp_outbox_result_v2(
  p_outbox uuid,p_lease_token uuid,p_result text,
  p_transport_reference text default null,p_error_code text default null,
  p_retry_after integer default 60
) returns jsonb language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$
declare r public.whatsmedi_provider_whatsapp_outbox; v_state text; v_status text;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501'; end if;
  if p_result is null or p_result not in ('ACCEPTED','RETRYABLE','PERMANENT_FAILURE','UNKNOWN')
    or p_retry_after is null or p_retry_after not between 1 and 86400
    or length(coalesce(p_error_code,''))>128 then
    raise exception 'Invalid transport result' using errcode='22023'; end if;
  select * into strict r from public.whatsmedi_provider_whatsapp_outbox where id=p_outbox for update;
  if p_lease_token is null or r.lease_token is distinct from p_lease_token then
    raise exception 'Stale or foreign lease' using errcode='42501'; end if;
  if r.transport_state in ('ACCEPTED','DELIVERED','READ') then
    if p_result<>'ACCEPTED' or r.transport_reference is distinct from p_transport_reference then
      raise exception 'Conflicting transport replay' using errcode='23514'; end if;
    return jsonb_build_object('outboxId',r.id,'transportState',r.transport_state,'replayed',true);
  end if;
  if p_result='ACCEPTED' and (nullif(btrim(p_transport_reference),'') is null
       or length(p_transport_reference)>512) then
    raise exception 'Genuine transport reference required' using errcode='22023'; end if;
  if r.transport_state not in ('CLAIMED','DISPATCHING','UNKNOWN') then
    raise exception 'Active attempt required' using errcode='23514'; end if;
  if p_result='ACCEPTED' and r.dispatch_started_at is null then
    raise exception 'Dispatch boundary required before acceptance' using errcode='23514'; end if;
  if p_result='UNKNOWN' and r.dispatch_started_at is null then
    raise exception 'Unknown outcome requires dispatch' using errcode='23514'; end if;
  if r.transport_state='UNKNOWN' and p_result<>'ACCEPTED' then
    raise exception 'Unknown dispatch requires reconciliation' using errcode='23514'; end if;
  v_state:=case p_result when 'ACCEPTED' then 'ACCEPTED'
    when 'UNKNOWN' then 'UNKNOWN' when 'PERMANENT_FAILURE' then 'FAILED'
    else case when r.attempt_count>=5 then 'DEAD_LETTER' else 'RETRY_WAIT' end end;
  v_status:=case when v_state='ACCEPTED' then 'SENT'
    when v_state='RETRY_WAIT' then 'QUEUED' else 'FAILED' end;
  update public.whatsmedi_provider_whatsapp_outbox set status=v_status,transport_state=v_state,
    transport_reference=case when p_result='ACCEPTED' then p_transport_reference else transport_reference end,
    sent_at=case when p_result='ACCEPTED' then now() else sent_at end,
    transport_error_code=p_error_code,
    next_attempt_at=case when v_state='RETRY_WAIT' then now()+make_interval(secs=>p_retry_after) else next_attempt_at end
  where id=p_outbox;
  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(r.account_id,r.correlation_id,'provider.whatsapp.transport_result_v2',
    jsonb_build_object('outboxId',r.id,'attempt',r.attempt_count,'transportState',v_state,
      'transportReference',p_transport_reference,'errorCode',p_error_code));
  return jsonb_build_object('outboxId',r.id,'transportState',v_state,'replayed',false);
end $$;

create or replace function public.whatsmedi_provider_whatsapp_delivery_record(
  p_account uuid,p_event_key text,p_transport_reference text,p_status text,p_occurred_at timestamptz
) returns jsonb language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$
declare r public.whatsmedi_provider_whatsapp_outbox; old_receipt public.whatsmedi_provider_whatsapp_receipts;
  inserted integer; new_state text;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501'; end if;
  if p_account is null or nullif(btrim(p_event_key),'') is null or length(p_event_key)>256
    or nullif(btrim(p_transport_reference),'') is null or p_status is null
    or p_status not in ('sent','delivered','read','failed') or p_occurred_at is null
    or p_occurred_at>now()+interval '5 minutes' then
    raise exception 'Invalid delivery receipt' using errcode='22023'; end if;
  -- STRICT denies absent or ambiguous account/message mapping.
  select * into strict r from public.whatsmedi_provider_whatsapp_outbox
    where account_id=p_account and transport_reference=p_transport_reference for update;
  select * into old_receipt from public.whatsmedi_provider_whatsapp_receipts
    where account_id=p_account and event_key=p_event_key;
  if found then
    if old_receipt.outbox_id<>r.id or old_receipt.delivery_status<>p_status
       or old_receipt.occurred_at<>p_occurred_at then
      raise exception 'Conflicting receipt replay' using errcode='23514'; end if;
    return jsonb_build_object('outboxId',r.id,'transportState',r.transport_state,'replayed',true);
  end if;
  insert into public.whatsmedi_provider_whatsapp_receipts(
    account_id,event_key,outbox_id,transport_reference,delivery_status,occurred_at)
  values(p_account,p_event_key,r.id,p_transport_reference,p_status,p_occurred_at)
  on conflict(account_id,event_key) do nothing;
  get diagnostics inserted=row_count;
  if inserted<>1 then raise exception 'Concurrent receipt conflict; retry' using errcode='40001'; end if;
  new_state:=case
    when r.transport_state='READ' or p_status='read' then 'READ'
    when r.transport_state='DELIVERED' or p_status='delivered' then 'DELIVERED'
    when p_status='failed' or r.transport_state='FAILED' then 'FAILED'
    else 'ACCEPTED' end;
  update public.whatsmedi_provider_whatsapp_outbox set transport_state=new_state,
    status=case when new_state='FAILED' then 'FAILED' else 'SENT' end,
    delivered_at=case when p_status in ('delivered','read') then coalesce(delivered_at,p_occurred_at) else delivered_at end,
    read_at=case when p_status='read' then coalesce(read_at,p_occurred_at) else read_at end
  where id=r.id;
  return jsonb_build_object('outboxId',r.id,'transportState',new_state,'replayed',false);
end $$;

-- Unsafe unleased consumers must upgrade explicitly rather than silently bypass fencing.
create or replace function public.whatsmedi_provider_whatsapp_outbox_claim(p_limit integer default 20)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
  raise exception 'Use lease-fenced outbox_claim_v2' using errcode='0A000';
end $$;
create or replace function public.whatsmedi_provider_whatsapp_outbox_result(
  p_outbox uuid,p_status text,p_transport_reference text,p_error_code text default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
  raise exception 'Use lease-fenced outbox_result_v2' using errcode='0A000';
end $$;

revoke execute on function public.whatsmedi_provider_whatsapp_outbox_claim_v2(text,integer,integer),
  public.whatsmedi_provider_whatsapp_outbox_dispatch_v2(uuid,uuid),
  public.whatsmedi_provider_whatsapp_outbox_result_v2(uuid,uuid,text,text,text,integer),
  public.whatsmedi_provider_whatsapp_delivery_record(uuid,text,text,text,timestamptz)
  from public,anon,authenticated;
grant execute on function public.whatsmedi_provider_whatsapp_outbox_claim_v2(text,integer,integer),
  public.whatsmedi_provider_whatsapp_outbox_dispatch_v2(uuid,uuid),
  public.whatsmedi_provider_whatsapp_outbox_result_v2(uuid,uuid,text,text,text,integer),
  public.whatsmedi_provider_whatsapp_delivery_record(uuid,text,text,text,timestamptz)
  to service_role;

