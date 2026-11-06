-- Local-only, forward-only WaPilot transport-readiness ledger.
--
-- This is not a vendor integration: it persists only opaque, server-derived
-- envelopes and outbound-ready intents. No endpoint, credential, recipient,
-- message content, or successful delivery transition is available here.
begin;

create table public.whatsmedi_wapilot_channel_identities (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  channel_reference text not null check(length(trim(channel_reference)) between 8 and 240),
  binding_version text not null check(length(trim(binding_version)) between 1 and 80),
  status text not null default 'active' check(status in ('active','revoked')),
  verified_by uuid not null references auth.users(id),
  verified_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id),
  revocation_reason text,
  created_at timestamptz not null default now(),
  unique(account_id,channel_reference),
  check(
    (status='active' and revoked_at is null and revoked_by is null and revocation_reason is null)
    or (status='revoked' and revoked_at is not null and revoked_by is not null and revocation_reason is not null)
  )
);

create table public.whatsmedi_wapilot_transport_health (
  channel_identity_id uuid primary key references public.whatsmedi_wapilot_channel_identities(id) on delete restrict,
  account_id uuid not null references public.accounts(id),
  state text not null check(state in ('unverified','unavailable','degraded','healthy')),
  last_error_code text check(last_error_code is null or length(trim(last_error_code)) between 1 and 120),
  observed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.whatsmedi_wapilot_transport_messages (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  channel_identity_id uuid not null references public.whatsmedi_wapilot_channel_identities(id) on delete restrict,
  direction text not null check(direction in ('inbound','outbound')),
  message_kind text not null check(message_kind in ('inbound_received','outbound_ready')),
  correlation_id text not null check(length(trim(correlation_id)) between 8 and 160),
  idempotency_key text not null check(length(trim(idempotency_key)) between 8 and 200),
  inbound_wamid text,
  in_reply_to_wamid text,
  provider_message_id text,
  payload_sha256 text not null check(payload_sha256 ~ '^[a-f0-9]{64}$'),
  recipient_binding_reference text,
  rendering_reference text,
  delivery_state text not null check(delivery_state in ('received','outbound_ready','retry_pending','unavailable')),
  retry_count integer not null default 0 check(retry_count between 0 and 100),
  next_retry_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(account_id,idempotency_key),
  check(
    (direction='inbound' and message_kind='inbound_received' and inbound_wamid is not null
      and recipient_binding_reference is null and rendering_reference is null
      and delivery_state='received' and retry_count=0 and next_retry_at is null)
    or (direction='outbound' and message_kind='outbound_ready' and inbound_wamid is null
      and recipient_binding_reference is not null and rendering_reference is not null
      and delivery_state in ('outbound_ready','retry_pending','unavailable'))
  ),
  check((delivery_state='retry_pending' and next_retry_at is not null) or delivery_state<>'retry_pending')
);
create unique index whatsmedi_wapilot_transport_inbound_wamid
  on public.whatsmedi_wapilot_transport_messages(channel_identity_id,inbound_wamid)
  where inbound_wamid is not null;
create index whatsmedi_wapilot_transport_messages_owner
  on public.whatsmedi_wapilot_transport_messages(account_id,channel_identity_id,delivery_state,created_at);

-- The table reserves the delivery-receipt contract. This migration does not
-- create an RPC that can accept a receipt, because the vendor signature
-- verifier is not yet authorised or implemented.
create table public.whatsmedi_wapilot_delivery_receipts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  transport_message_id uuid not null references public.whatsmedi_wapilot_transport_messages(id) on delete restrict,
  receipt_reference text not null check(length(trim(receipt_reference)) between 8 and 240),
  provider_message_id text,
  wamid text,
  receipt_state text not null check(receipt_state in ('pending_verification','accepted','rejected')),
  received_at timestamptz not null default now(),
  verified_at timestamptz,
  unique(account_id,transport_message_id,receipt_reference),
  check((receipt_state='accepted' and verified_at is not null) or receipt_state<>'accepted')
);

create table public.whatsmedi_wapilot_transport_commands (
  account_id uuid not null references public.accounts(id),
  command_key text not null check(length(command_key) between 8 and 200),
  actor_id uuid not null references auth.users(id),
  operation text not null check(operation in (
    'wapilot_transport.register_inbound','wapilot_transport.queue_outbound',
    'wapilot_transport.schedule_retry','wapilot_transport.mark_unavailable'
  )),
  payload_sha256 text not null check(payload_sha256 ~ '^[a-f0-9]{64}$'),
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key(account_id,command_key)
);

create function public.whatsmedi_wapilot_transport_set_updated_at()
returns trigger language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
  new.updated_at:=now();
  return new;
end $$;
create trigger whatsmedi_wapilot_transport_health_updated_at
before update on public.whatsmedi_wapilot_transport_health
for each row execute function public.whatsmedi_wapilot_transport_set_updated_at();
create trigger whatsmedi_wapilot_transport_messages_updated_at
before update on public.whatsmedi_wapilot_transport_messages
for each row execute function public.whatsmedi_wapilot_transport_set_updated_at();

alter table public.whatsmedi_wapilot_channel_identities enable row level security;
alter table public.whatsmedi_wapilot_transport_health enable row level security;
alter table public.whatsmedi_wapilot_transport_messages enable row level security;
alter table public.whatsmedi_wapilot_delivery_receipts enable row level security;
alter table public.whatsmedi_wapilot_transport_commands enable row level security;
revoke all on public.whatsmedi_wapilot_channel_identities,
  public.whatsmedi_wapilot_transport_health,
  public.whatsmedi_wapilot_transport_messages,
  public.whatsmedi_wapilot_delivery_receipts,
  public.whatsmedi_wapilot_transport_commands
from public,anon,authenticated,service_role;

create function public.whatsmedi_wapilot_transport_apply(
  p_account uuid,
  p_actor uuid,
  p_key text,
  p_operation text,
  p_payload jsonb,
  p_payload_sha256 text
)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  v_channel uuid;
  v_channel_row public.whatsmedi_wapilot_channel_identities%rowtype;
  v_prior public.whatsmedi_wapilot_transport_commands%rowtype;
  v_message public.whatsmedi_wapilot_transport_messages%rowtype;
  v_message_id uuid;
  v_result jsonb;
  v_correlation text;
  v_wamid text;
  v_recipient_ref text;
  v_rendering_ref text;
  v_next_retry timestamptz;
  v_error_code text;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  if p_key is null or length(p_key) not between 8 and 200
    or p_operation not in ('register_inbound','queue_outbound','schedule_retry','mark_unavailable')
    or jsonb_typeof(p_payload)<>'object'
    or p_payload_sha256 is null or p_payload_sha256 !~ '^[a-f0-9]{64}$'
    or coalesce(p_payload->>'channelIdentityId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Invalid WaPilot transport command' using errcode='22023';
  end if;
  perform public.whatsmedi_require_permission(p_account,p_actor,'operations:write');
  v_channel:=(p_payload->>'channelIdentityId')::uuid;
  select * into v_channel_row from public.whatsmedi_wapilot_channel_identities
    where id=v_channel and account_id=p_account and status='active' for share;
  if not found then
    raise exception 'Active channel identity required' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('wapilot-transport:'||p_account::text||':'||p_key,0));
  select * into v_prior from public.whatsmedi_wapilot_transport_commands
    where account_id=p_account and command_key=p_key;
  if found then
    if v_prior.actor_id<>p_actor or v_prior.operation<>('wapilot_transport.'||p_operation)
      or v_prior.payload_sha256<>p_payload_sha256 then
      raise exception 'WaPilot transport idempotency conflict' using errcode='23505';
    end if;
    return v_prior.result||jsonb_build_object('replayed',true);
  end if;

  if p_operation='register_inbound' then
    v_correlation:=nullif(trim(p_payload->>'correlationId'),'');
    v_wamid:=nullif(trim(p_payload->>'wamid'),'');
    if v_correlation is null or length(v_correlation) not between 8 and 160
      or v_wamid is null or length(v_wamid) not between 8 and 512
      or coalesce(p_payload->>'payloadSha256','') !~ '^[a-f0-9]{64}$' then
      raise exception 'Invalid verified inbound envelope' using errcode='22023';
    end if;
    insert into public.whatsmedi_wapilot_transport_messages(
      account_id,channel_identity_id,direction,message_kind,correlation_id,
      idempotency_key,inbound_wamid,payload_sha256,delivery_state,created_by
    ) values(
      p_account,v_channel,'inbound','inbound_received',v_correlation,p_key,
      v_wamid,p_payload->>'payloadSha256','received',p_actor
    ) on conflict(channel_identity_id,inbound_wamid) where inbound_wamid is not null
      do nothing returning * into v_message;
    if v_message.id is null then
      select * into v_message from public.whatsmedi_wapilot_transport_messages
       where channel_identity_id=v_channel and inbound_wamid=v_wamid;
      v_result:=jsonb_build_object('messageId',v_message.id,'correlationId',v_message.correlation_id,
        'state',v_message.delivery_state,'direction',v_message.direction,'replayed',true);
    else
      v_result:=jsonb_build_object('messageId',v_message.id,'correlationId',v_correlation,
        'state','received','direction','inbound','replayed',false);
    end if;
  elsif p_operation='queue_outbound' then
    v_correlation:=nullif(trim(p_payload->>'correlationId'),'');
    v_recipient_ref:=nullif(trim(p_payload->>'recipientBindingReference'),'');
    v_rendering_ref:=nullif(trim(p_payload->>'renderingReference'),'');
    if v_correlation is null or length(v_correlation) not between 8 and 160
      or v_recipient_ref is null or length(v_recipient_ref) not between 8 and 240
      or v_rendering_ref is null or length(v_rendering_ref) not between 8 and 240
      or v_recipient_ref ~ '^\\+?[0-9]+$'
      or v_rendering_ref ~ '^\\+?[0-9]+$'
      or coalesce(p_payload->>'payloadSha256','') !~ '^[a-f0-9]{64}$'
      or (p_payload ? 'inReplyToWamid' and p_payload->>'inReplyToWamid' is not null
        and length(trim(p_payload->>'inReplyToWamid')) not between 8 and 512) then
      raise exception 'Invalid outbound-ready WaPilot envelope' using errcode='22023';
    end if;
    insert into public.whatsmedi_wapilot_transport_messages(
      account_id,channel_identity_id,direction,message_kind,correlation_id,
      idempotency_key,in_reply_to_wamid,payload_sha256,recipient_binding_reference,
      rendering_reference,delivery_state,created_by
    ) values(
      p_account,v_channel,'outbound','outbound_ready',v_correlation,p_key,
      nullif(trim(p_payload->>'inReplyToWamid'),''),p_payload->>'payloadSha256',
      v_recipient_ref,v_rendering_ref,'outbound_ready',p_actor
    ) returning * into v_message;
    v_result:=jsonb_build_object('messageId',v_message.id,'correlationId',v_correlation,
      'state','outbound_ready','direction','outbound','replayed',false,
      'deliveryClaimed',false);
  elsif p_operation='schedule_retry' then
    if coalesce(p_payload->>'messageId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(p_payload->>'nextRetryAt','') !~ '^[0-9]{4}-[0-9][0-9]-[0-9][0-9]T.*(Z|[+-][0-9][0-9]:[0-9][0-9])$' then
      raise exception 'Message identifier and retry instant required' using errcode='22023';
    end if;
    v_message_id:=(p_payload->>'messageId')::uuid;
    v_next_retry:=(p_payload->>'nextRetryAt')::timestamptz;
    select * into v_message from public.whatsmedi_wapilot_transport_messages
      where id=v_message_id and account_id=p_account and channel_identity_id=v_channel
        and direction='outbound' and delivery_state in ('outbound_ready','retry_pending','unavailable')
      for update;
    if not found or v_next_retry<=now() then
      raise exception 'Retryable outbound-ready message required' using errcode='42501';
    end if;
    update public.whatsmedi_wapilot_transport_messages set delivery_state='retry_pending',
      retry_count=retry_count+1,next_retry_at=v_next_retry where id=v_message.id returning * into v_message;
    v_result:=jsonb_build_object('messageId',v_message.id,'correlationId',v_message.correlation_id,
      'state','retry_pending','retryCount',v_message.retry_count,'replayed',false,
      'deliveryClaimed',false);
  else
    if coalesce(p_payload->>'messageId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(p_payload->>'errorCode','') !~ '^[a-z][a-z0-9_.-]{2,119}$' then
      raise exception 'Message identifier and bounded transport error required' using errcode='22023';
    end if;
    v_message_id:=(p_payload->>'messageId')::uuid;
    v_error_code:=p_payload->>'errorCode';
    select * into v_message from public.whatsmedi_wapilot_transport_messages
      where id=v_message_id and account_id=p_account and channel_identity_id=v_channel
        and direction='outbound' and delivery_state in ('outbound_ready','retry_pending','unavailable')
      for update;
    if not found then
      raise exception 'Outbound-ready message required' using errcode='42501';
    end if;
    update public.whatsmedi_wapilot_transport_messages set delivery_state='unavailable',next_retry_at=null
      where id=v_message.id returning * into v_message;
    insert into public.whatsmedi_wapilot_transport_health(
      channel_identity_id,account_id,state,last_error_code,observed_at
    ) values(v_channel,p_account,'unavailable',v_error_code,now())
    on conflict(channel_identity_id) do update set state='unavailable',last_error_code=excluded.last_error_code,
      observed_at=excluded.observed_at;
    v_result:=jsonb_build_object('messageId',v_message.id,'correlationId',v_message.correlation_id,
      'state','unavailable','replayed',false,'deliveryClaimed',false);
  end if;

  insert into public.whatsmedi_wapilot_transport_commands(
    account_id,command_key,actor_id,operation,payload_sha256,result
  ) values(p_account,p_key,p_actor,'wapilot_transport.'||p_operation,p_payload_sha256,v_result);
  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(p_account,p_key,'wapilot_transport.'||p_operation,
    jsonb_build_object('channelIdentityId',v_channel,'messageId',v_result->>'messageId',
      'state',v_result->>'state','direction',v_result->>'direction',
      'deliveryClaimed',false));
  return v_result;
end $$;

create function public.whatsmedi_wapilot_transport_snapshot(
  p_account uuid,
  p_actor uuid,
  p_channel uuid
)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare v_result jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  perform public.whatsmedi_require_permission(p_account,p_actor,'operations:read');
  if not exists(select 1 from public.whatsmedi_wapilot_channel_identities
    where id=p_channel and account_id=p_account and status='active') then
    raise exception 'Active channel identity required' using errcode='42501';
  end if;
  v_result:=jsonb_build_object(
    'health',coalesce((select jsonb_build_object('state',h.state,'lastErrorCode',h.last_error_code,
      'observedAt',h.observed_at) from public.whatsmedi_wapilot_transport_health h
      where h.channel_identity_id=p_channel and h.account_id=p_account),
      jsonb_build_object('state','unverified','lastErrorCode',null,'observedAt',null)),
    'messages',coalesce((select jsonb_agg(jsonb_build_object(
      'id',m.id,'direction',m.direction,'correlationId',m.correlation_id,
      'inboundWamid',m.inbound_wamid,'inReplyToWamid',m.in_reply_to_wamid,
      'providerMessageId',m.provider_message_id,'state',m.delivery_state,
      'retryCount',m.retry_count,'nextRetryAt',m.next_retry_at,'createdAt',m.created_at
    ) order by m.created_at,m.id) from public.whatsmedi_wapilot_transport_messages m
      where m.account_id=p_account and m.channel_identity_id=p_channel),'[]'::jsonb)
  );
  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(p_account,gen_random_uuid()::text,'wapilot_transport.read',
    jsonb_build_object('channelIdentityId',p_channel,'deliveryClaimed',false));
  return v_result;
end $$;

revoke all on function public.whatsmedi_wapilot_transport_apply(uuid,uuid,text,text,jsonb,text),
  public.whatsmedi_wapilot_transport_snapshot(uuid,uuid,uuid)
from public,anon,authenticated,service_role;
grant execute on function public.whatsmedi_wapilot_transport_apply(uuid,uuid,text,text,jsonb,text),
  public.whatsmedi_wapilot_transport_snapshot(uuid,uuid,uuid)
to service_role;

commit;
