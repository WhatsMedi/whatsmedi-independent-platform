
begin;

create table if not exists public.wm_bridge_bindings (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  customer_id uuid not null references public.contacts(id) on delete cascade,
  person_id uuid not null references public.whatsmedi_persons(id) on delete restrict,
  provider_id uuid not null,
  service_id uuid,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(account_id, customer_id, person_id, provider_id),
  foreign key(account_id, person_id)
    references public.whatsmedi_person_accounts(account_id, person_id),
  foreign key(account_id, provider_id)
    references public.whatsmedi_providers(account_id, id),
  foreign key(account_id, service_id)
    references public.whatsmedi_services(account_id, id)
);

create table if not exists public.wm_bridge_product_rules (
  catalogue_id text primary key,
  classification text not null check (classification in ('ALLOWED','RESTRICTED','BLOCKED')),
  prescription_required boolean not null default false,
  valid_until timestamptz not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wm_bridge_requests (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  customer_id uuid not null references public.contacts(id) on delete restrict,
  person_id uuid not null references public.whatsmedi_persons(id) on delete restrict,
  binding_id uuid not null references public.wm_bridge_bindings(id) on delete restrict,
  state text not null default 'REQUESTED'
    check (state in ('REQUESTED','REVIEWED','QUOTED','ORDERED','FULFILMENT','COMPLETED','EXCEPTION','CANCELLED')),
  sequence integer not null default 1 check (sequence > 0),
  request_payload jsonb not null default '{}'::jsonb,
  document_ids jsonb not null default '[]'::jsonb,
  quote jsonb,
  accepted_quote jsonb,
  payment_state text not null default 'EXTERNAL_CONFIRMATION_REQUIRED',
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(account_id, person_id)
    references public.whatsmedi_person_accounts(account_id, person_id)
);

create table if not exists public.wm_bridge_events (
  event_id uuid primary key,
  account_id uuid not null references public.accounts(id) on delete cascade,
  request_id uuid references public.wm_bridge_requests(id) on delete cascade,
  actor_id uuid references auth.users(id),
  action text not null,
  fingerprint text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(account_id, fingerprint)
);

create table if not exists public.wm_bridge_upload_grants (
  id uuid primary key,
  account_id uuid not null references public.accounts(id) on delete cascade,
  customer_id uuid not null references public.contacts(id) on delete cascade,
  binding_id uuid not null references public.wm_bridge_bindings(id) on delete cascade,
  token_hash text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists wm_bridge_bindings_customer_idx
  on public.wm_bridge_bindings(account_id,customer_id,active);
create index if not exists wm_bridge_bindings_provider_idx
  on public.wm_bridge_bindings(account_id,provider_id,active);
create index if not exists wm_bridge_requests_account_state_idx
  on public.wm_bridge_requests(account_id,state,created_at desc);
create index if not exists wm_bridge_requests_binding_idx
  on public.wm_bridge_requests(binding_id,created_at desc);
create index if not exists wm_bridge_events_request_idx
  on public.wm_bridge_events(request_id,created_at);

alter table public.wm_bridge_bindings enable row level security;
alter table public.wm_bridge_product_rules enable row level security;
alter table public.wm_bridge_requests enable row level security;
alter table public.wm_bridge_events enable row level security;
alter table public.wm_bridge_upload_grants enable row level security;

revoke all on public.wm_bridge_bindings,
  public.wm_bridge_product_rules,
  public.wm_bridge_requests,
  public.wm_bridge_events,
  public.wm_bridge_upload_grants
from public,anon,authenticated;

grant select on public.wm_bridge_bindings, public.wm_bridge_product_rules to authenticated;
grant select,insert,update,delete on public.wm_bridge_bindings,
  public.wm_bridge_product_rules,
  public.wm_bridge_requests,
  public.wm_bridge_events,
  public.wm_bridge_upload_grants
to service_role;

drop policy if exists wm_bridge_bindings_customer_read on public.wm_bridge_bindings;
create policy wm_bridge_bindings_customer_read
on public.wm_bridge_bindings for select to authenticated
using (
  exists (
    select 1 from public.contacts c
    where c.id=customer_id
      and c.account_id=account_id
      and c.user_id=(select auth.uid())
  )
  or exists (
    select 1 from public.profiles p
    where p.account_id=account_id
      and p.user_id=(select auth.uid())
      and p.account_role::text in ('owner','admin','agent')
  )
);

drop policy if exists wm_bridge_product_rules_authenticated_read on public.wm_bridge_product_rules;
create policy wm_bridge_product_rules_authenticated_read
on public.wm_bridge_product_rules for select to authenticated
using (classification='ALLOWED' and valid_until>now());

create or replace function public.wm_bridge_authorize(
  p_account uuid,
  p_customer uuid,
  p_person uuid,
  p_binding uuid
) returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare b public.wm_bridge_bindings%rowtype;
begin
  select * into b from public.wm_bridge_bindings
  where id=p_binding and account_id=p_account and customer_id=p_customer
    and person_id=p_person and active;
  if b.id is null then
    raise exception 'binding_denied' using errcode='42501';
  end if;
  if current_user <> 'service_role'
     and not exists (
       select 1 from public.contacts c
       where c.id=p_customer and c.account_id=p_account and c.user_id=auth.uid()
     )
     and not exists (
       select 1 from public.profiles p
       where p.account_id=p_account and p.user_id=auth.uid()
         and p.account_role::text in ('owner','admin','agent')
     ) then
    raise exception 'identity_scope_denied' using errcode='42501';
  end if;
  return jsonb_build_object(
    'bindingId',b.id,'accountId',b.account_id,'customerId',b.customer_id,
    'personId',b.person_id,'providerId',b.provider_id,'serviceId',b.service_id
  );
end $$;

create or replace function public.wm_bridge_issue_grant(p_grant jsonb)
returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare
  v_id uuid:=coalesce(nullif(p_grant->>'id','')::uuid,gen_random_uuid());
  v_account uuid:=(p_grant->>'accountId')::uuid;
  v_customer uuid:=(p_grant->>'customerId')::uuid;
  v_binding uuid:=(p_grant->>'bindingId')::uuid;
  v_hash text:=coalesce(p_grant->>'tokenHash','');
  v_expires timestamptz:=coalesce((p_grant->>'expiresAt')::timestamptz,now()+interval '15 minutes');
  b public.wm_bridge_bindings%rowtype;
begin
  select * into b from public.wm_bridge_bindings where id=v_binding and account_id=v_account and customer_id=v_customer and active;
  if b.id is null then raise exception 'binding_denied' using errcode='42501'; end if;
  perform public.wm_bridge_authorize(v_account,v_customer,b.person_id,v_binding);
  if length(v_hash)<16 then raise exception 'invalid_grant' using errcode='22023'; end if;
  insert into public.wm_bridge_upload_grants(id,account_id,customer_id,binding_id,token_hash,expires_at)
  values(v_id,v_account,v_customer,v_binding,v_hash,v_expires)
  on conflict(id) do update set token_hash=excluded.token_hash,expires_at=excluded.expires_at;
  return jsonb_build_object('id',v_id,'expiresAt',v_expires);
end $$;

create or replace function public.wm_bridge_submit(
  p_request jsonb,
  p_documents jsonb,
  p_session jsonb
) returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare
  v_account uuid:=coalesce(nullif(p_session->>'accountId','')::uuid,nullif(p_request->>'accountId','')::uuid);
  v_customer uuid:=coalesce(nullif(p_session->>'customerId','')::uuid,nullif(p_request->>'customerId','')::uuid);
  v_person uuid:=coalesce(nullif(p_session->>'personId','')::uuid,nullif(p_request->>'personId','')::uuid);
  v_binding uuid:=coalesce(nullif(p_request->>'bindingId','')::uuid,nullif(p_session->>'bindingId','')::uuid);
  v_request uuid:=coalesce(nullif(p_request->>'requestId','')::uuid,nullif(p_request->>'id','')::uuid,gen_random_uuid());
  v_event uuid:=coalesce(nullif(p_session->>'eventId','')::uuid,nullif(p_request->>'eventId','')::uuid,gen_random_uuid());
  v_fingerprint text:=coalesce(nullif(p_session->>'fingerprint',''),nullif(p_request->>'fingerprint',''),v_event::text);
  prior public.wm_bridge_requests%rowtype;
begin
  if v_account is null or v_customer is null or v_person is null or v_binding is null then
    raise exception 'request_scope_required' using errcode='22023';
  end if;
  perform public.wm_bridge_authorize(v_account,v_customer,v_person,v_binding);
  perform pg_advisory_xact_lock(hashtextextended('wm_bridge:'||v_account::text||':'||v_fingerprint,0));

  select r.* into prior
  from public.wm_bridge_events e
  join public.wm_bridge_requests r on r.id=e.request_id
  where e.account_id=v_account and e.fingerprint=v_fingerprint;
  if prior.id is not null then
    return jsonb_build_object(
      'requestId',prior.id,'state',prior.state,'sequence',prior.sequence,
      'projection','OPERATIONAL_CRM_PROJECTION','replayed',true
    );
  end if;

  insert into public.wm_bridge_requests(
    id,account_id,customer_id,person_id,binding_id,state,request_payload,document_ids
  ) values(
    v_request,v_account,v_customer,v_person,v_binding,'REQUESTED',
    coalesce(p_request,'{}'::jsonb),coalesce(p_documents,'[]'::jsonb)
  );

  insert into public.wm_bridge_events(event_id,account_id,request_id,actor_id,action,fingerprint,payload)
  values(v_event,v_account,v_request,auth.uid(),'REQUEST_SUBMITTED',v_fingerprint,coalesce(p_request,'{}'::jsonb));

  return jsonb_build_object(
    'requestId',v_request,'state','REQUESTED','sequence',1,
    'projection','OPERATIONAL_CRM_PROJECTION','replayed',false
  );
end $$;

create or replace function public.wm_bridge_provider_inbox(
  p_account uuid,
  p_actor uuid
) returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare result jsonb;
begin
  if p_actor is distinct from auth.uid() and current_user <> 'service_role' then
    raise exception 'actor_scope_denied' using errcode='42501';
  end if;
  perform public.whatsmedi_require_permission(p_account,p_actor,'operations:read');
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'bindingId',r.binding_id,
      'requestId',r.id,
      'state',r.state,
      'sequence',r.sequence,
      'quote',r.quote
    ) order by r.created_at
  ),'[]'::jsonb)
  into result
  from public.wm_bridge_requests r
  where r.account_id=p_account;
  return result;
end $$;

create or replace function public.wm_bridge_review(
  p_account uuid,
  p_actor uuid,
  p_request uuid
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
  p_account uuid,
  p_actor uuid,
  p_request uuid,
  p_reference text,
  p_version integer,
  p_currency text,
  p_total_minor bigint,
  p_expires_at timestamptz,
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

create or replace function public.wm_bridge_customer_accept_quote(
  p_account uuid,
  p_customer uuid,
  p_person uuid,
  p_binding uuid,
  p_request uuid,
  p_reference text,
  p_version integer,
  p_event_id uuid,
  p_fingerprint text
) returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare r public.wm_bridge_requests%rowtype;
begin
  perform public.wm_bridge_authorize(p_account,p_customer,p_person,p_binding);
  perform pg_advisory_xact_lock(hashtextextended('wm_bridge_accept:'||p_account::text||':'||p_fingerprint,0));
  if exists(select 1 from public.wm_bridge_events where account_id=p_account and fingerprint=p_fingerprint) then
    select * into r from public.wm_bridge_requests where id=p_request and account_id=p_account;
    return jsonb_build_object('requestId',r.id,'state',r.state,'sequence',r.sequence,'replayed',true);
  end if;
  select * into r from public.wm_bridge_requests
  where id=p_request and account_id=p_account and customer_id=p_customer
    and person_id=p_person and binding_id=p_binding
  for update;
  if r.id is null then raise exception 'request_scope_denied' using errcode='42501'; end if;
  if r.state<>'QUOTED'
     or r.quote->>'reference' is distinct from p_reference
     or coalesce((r.quote->>'version')::integer,0)<>p_version
     or coalesce((r.quote->>'expiresAt')::timestamptz,now()-interval '1 second')<=now() then
    raise exception 'quote_not_current' using errcode='42501';
  end if;
  update public.wm_bridge_requests
  set state='ORDERED',sequence=sequence+1,updated_at=now(),
      accepted_quote=quote||jsonb_build_object('acceptedAt',now(),'status','ACCEPTED'),
      payment_state='EXTERNAL_CONFIRMATION_REQUIRED'
  where id=p_request
  returning * into r;
  insert into public.wm_bridge_events(event_id,account_id,request_id,actor_id,action,fingerprint,payload)
  values(p_event_id,p_account,p_request,auth.uid(),'QUOTE_ACCEPTED',p_fingerprint,r.accepted_quote);
  return jsonb_build_object(
    'requestId',r.id,'state',r.state,'sequence',r.sequence,
    'paymentState',r.payment_state,'replayed',false
  );
end $$;

revoke all on function public.wm_bridge_authorize(uuid,uuid,uuid,uuid),
  public.wm_bridge_issue_grant(jsonb),
  public.wm_bridge_submit(jsonb,jsonb,jsonb),
  public.wm_bridge_provider_inbox(uuid,uuid),
  public.wm_bridge_review(uuid,uuid,uuid),
  public.wm_bridge_provider_quote(uuid,uuid,uuid,text,integer,text,bigint,timestamptz,uuid,text),
  public.wm_bridge_customer_accept_quote(uuid,uuid,uuid,uuid,uuid,text,integer,uuid,text)
from public,anon,authenticated;

grant execute on function public.wm_bridge_authorize(uuid,uuid,uuid,uuid),
  public.wm_bridge_issue_grant(jsonb),
  public.wm_bridge_submit(jsonb,jsonb,jsonb),
  public.wm_bridge_customer_accept_quote(uuid,uuid,uuid,uuid,uuid,text,integer,uuid,text)
to authenticated,service_role;

grant execute on function public.wm_bridge_provider_inbox(uuid,uuid),
  public.wm_bridge_review(uuid,uuid,uuid),
  public.wm_bridge_provider_quote(uuid,uuid,uuid,text,integer,text,bigint,timestamptz,uuid,text)
to authenticated,service_role;

insert into public.wm_bridge_product_rules(catalogue_id,classification,prescription_required,valid_until,metadata)
values
 ('medicine-list-request','ALLOWED',false,now()+interval '365 days',jsonb_build_object('kind','medicine_list')),
 ('prescription-request','ALLOWED',true,now()+interval '365 days',jsonb_build_object('kind','prescription')),
 ('refill-request','ALLOWED',true,now()+interval '365 days',jsonb_build_object('kind','refill'))
on conflict(catalogue_id) do update
set classification=excluded.classification,
    prescription_required=excluded.prescription_required,
    valid_until=excluded.valid_until,
    metadata=excluded.metadata,
    updated_at=now();

notify pgrst,'reload schema';
commit;

