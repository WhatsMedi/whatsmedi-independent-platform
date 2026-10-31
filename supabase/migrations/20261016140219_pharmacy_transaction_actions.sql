-- Forward-only, server-only pharmacy transaction actions.
-- This does not activate payment, dispensing, public listings, or a real provider.
-- It adds durable quote/acceptance state to the existing wm_bridge request/outbox authority.

create table public.wm_bridge_quotes (
 binding_id uuid not null references public.wm_bridge_bindings(id),
 request_id uuid not null references public.wm_bridge_requests(id),
 account_id uuid not null,
 reference text not null check(reference ~ '^[A-Z0-9][A-Z0-9-]{3,79}$'),
 version int not null check(version > 0),
 currency text not null check(currency = 'INR'),
 total_minor bigint not null check(total_minor >= 0),
 expires_at timestamptz not null,
 status text not null default 'OFFERED' check(status in('OFFERED','ACCEPTED','EXPIRED','REJECTED')),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 accepted_at timestamptz,
 primary key(binding_id,request_id,version),
 unique(binding_id,reference),
 foreign key(binding_id,account_id) references public.wm_bridge_bindings(id,account_id),
 check((status <> 'ACCEPTED') or accepted_at is not null)
);

create index wm_bridge_quotes_current_idx on public.wm_bridge_quotes(binding_id,request_id,status,expires_at desc);

create or replace function public.wm_bridge_provider_inbox(p_account uuid,p_actor uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if not exists(
  select 1 from public.wm_bridge_bindings b
  join public.profiles p on p.user_id=p_actor and p.account_id=p_account
  join public.whatsmedi_providers provider on provider.id=b.provider_id and provider.account_id=p_account
  where b.account_id=p_account and b.review_user_id=p_actor and b.active
   and provider.active and provider.participation_status='active' and provider.professional_verification='verified'
   and provider.mobile_verified_at is not null and nullif(trim(provider.participation_reference),'') is not null
   and nullif(trim(provider.verification_reference),'') is not null and provider.verification_actor is not null
   and provider.verification_actor<>provider.user_id and provider.verification_expires_at>now()
   and b.review_verified_by is not null and b.review_verified_by<>p_actor
   and b.review_expires_at>now() and nullif(trim(b.review_credential_reference),'') is not null
   and p.account_role::text in('owner','admin','agent')
 ) then raise exception 'qualified_pharmacist_required' using errcode='42501'; end if;
 return coalesce((
  select jsonb_agg(jsonb_build_object(
   'bindingId',p.binding_id,'requestId',p.request_id,'state',p.state,'sequence',p.sequence,
   'quote',q.quote,'paymentState','EXTERNAL_CONFIRMATION_REQUIRED'
  ) order by p.request_id)
  from public.wm_bridge_projection p
  join public.wm_bridge_bindings b on b.id=p.binding_id and b.account_id=p_account and b.review_user_id=p_actor
  left join lateral (
   select jsonb_build_object('reference',reference,'version',version,'currency',currency,'totalMinor',total_minor,'expiresAt',expires_at,'status',status) quote
   from public.wm_bridge_quotes q where q.binding_id=p.binding_id and q.request_id=p.request_id
   order by q.version desc limit 1
  ) q on true
 ), '[]'::jsonb);
end $$;

create or replace function public.wm_bridge_provider_action(
 p_account uuid,p_actor uuid,p_request uuid,p_action text,p_quote jsonb,p_event_id text,p_fingerprint text
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare req public.wm_bridge_requests%rowtype; prior public.wm_bridge_projection%rowtype;
 b public.wm_bridge_bindings%rowtype; existing public.wm_bridge_outbox%rowtype;
 quote_ref text; quote_version int; quote_total bigint; quote_expires timestamptz; next_sequence int;
begin
 if p_action not in('QUOTED','FULFILMENT','EXCEPTION') or p_event_id !~ '^[A-Za-z0-9._:-]{1,80}$' or length(p_fingerprint)<>64
 then raise exception 'invalid_transaction_action' using errcode='22023'; end if;
 select * into req from public.wm_bridge_requests where id=p_request and account_id=p_account;
 if not found then raise exception 'request_denied' using errcode='42501'; end if;
 select * into b from public.wm_bridge_bindings where id=req.binding_id and account_id=p_account and active;
 if not found or b.review_user_id is distinct from p_actor or b.review_verified_by is null or b.review_verified_by=p_actor
  or b.review_expires_at is null or b.review_expires_at<=now() or nullif(trim(b.review_credential_reference),'') is null
  or not exists(select 1 from public.profiles where user_id=p_actor and account_id=p_account and account_role::text in('owner','admin','agent'))
  or not exists(select 1 from public.wm_bridge_reviews r where r.binding_id=b.id and r.request_id=req.id and r.reviewer_id=p_actor and r.credential_reference=b.review_credential_reference)
 then raise exception 'qualified_pharmacist_required' using errcode='42501'; end if;
 perform public.wm_bridge_authorize(req.account_id,req.customer_id,req.person_id,req.binding_id);
 perform pg_advisory_xact_lock(hashtextextended(b.id::text||req.id::text,0));
 select * into existing from public.wm_bridge_outbox where binding_id=b.id and event_id=p_event_id;
 if found then
  if existing.fingerprint<>p_fingerprint then raise exception 'event_conflict' using errcode='23505'; end if;
  return jsonb_build_object('eventId',p_event_id,'status',existing.status,'duplicate',true);
 end if;
 select * into prior from public.wm_bridge_projection where binding_id=b.id and request_id=req.id for update;
 if not found then raise exception 'request_projection_pending' using errcode='22023'; end if;
 if p_action='QUOTED' then
  if prior.state<>'REQUESTED' then raise exception 'quote_transition_denied' using errcode='22023'; end if;
  quote_ref:=p_quote->>'reference'; quote_version:=(p_quote->>'version')::int; quote_total:=(p_quote->>'totalMinor')::bigint; quote_expires:=(p_quote->>'expiresAt')::timestamptz;
  if quote_ref is null or quote_ref !~ '^[A-Z0-9][A-Z0-9-]{3,79}$' or quote_version is null or quote_version<1
   or quote_total is null or quote_total<0 or p_quote->>'currency'<>'INR' or quote_expires is null
   or quote_expires<=now() or quote_expires>now()+interval '30 days'
  then raise exception 'invalid_quote' using errcode='22023'; end if;
  update public.wm_bridge_quotes set status='EXPIRED' where binding_id=b.id and request_id=req.id and status='OFFERED';
  insert into public.wm_bridge_quotes(binding_id,request_id,account_id,reference,version,currency,total_minor,expires_at,created_by)
  values(b.id,req.id,p_account,quote_ref,quote_version,'INR',quote_total,quote_expires,p_actor);
 elsif p_action='FULFILMENT' then
  if prior.state<>'ORDERED' then raise exception 'fulfilment_transition_denied' using errcode='22023'; end if;
 else
  if prior.state in('COMPLETED','EXCEPTION') then raise exception 'terminal_request' using errcode='22023'; end if;
 end if;
 next_sequence:=prior.sequence+1;
 insert into public.wm_bridge_outbox(binding_id,account_id,event_id,request_id,sequence,state,fingerprint,payload)
 values(b.id,p_account,p_event_id,req.id,next_sequence,p_action,p_fingerprint,'{}');
 return jsonb_build_object('eventId',p_event_id,'status','PENDING','duplicate',false,'paymentState','EXTERNAL_CONFIRMATION_REQUIRED');
end $$;

create or replace function public.wm_bridge_customer_accept_quote(
 p_account uuid,p_customer uuid,p_person uuid,p_binding uuid,p_request uuid,p_reference text,p_version int,p_event_id text,p_fingerprint text
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare prior public.wm_bridge_projection%rowtype; quote public.wm_bridge_quotes%rowtype; existing public.wm_bridge_outbox%rowtype;
begin
 if p_event_id !~ '^[A-Za-z0-9._:-]{1,80}$' or length(p_fingerprint)<>64 then raise exception 'invalid_transaction_action' using errcode='22023'; end if;
 perform public.wm_bridge_authorize(p_account,p_customer,p_person,p_binding);
 perform pg_advisory_xact_lock(hashtextextended(p_binding::text||p_request::text,0));
 select * into existing from public.wm_bridge_outbox where binding_id=p_binding and event_id=p_event_id;
 if found then
  if existing.fingerprint<>p_fingerprint then raise exception 'event_conflict' using errcode='23505'; end if;
  return jsonb_build_object('eventId',p_event_id,'status',existing.status,'duplicate',true);
 end if;
 select * into prior from public.wm_bridge_projection where binding_id=p_binding and request_id=p_request and account_id=p_account for update;
 if not found or prior.state<>'QUOTED' then raise exception 'quote_not_current' using errcode='22023'; end if;
 select * into quote from public.wm_bridge_quotes where binding_id=p_binding and request_id=p_request and reference=p_reference and version=p_version for update;
 if not found or quote.status<>'OFFERED' or quote.expires_at<=now() then raise exception 'quote_not_current' using errcode='22023'; end if;
 update public.wm_bridge_quotes set status='ACCEPTED',accepted_at=now() where binding_id=p_binding and request_id=p_request and version=p_version;
 insert into public.wm_bridge_outbox(binding_id,account_id,event_id,request_id,sequence,state,fingerprint,payload)
 values(p_binding,p_account,p_event_id,p_request,prior.sequence+1,'ORDERED',p_fingerprint,'{}');
 return jsonb_build_object('eventId',p_event_id,'status','PENDING','duplicate',false,'paymentState','EXTERNAL_CONFIRMATION_REQUIRED');
end $$;

alter table public.wm_bridge_quotes enable row level security;
revoke all on public.wm_bridge_quotes from public,anon,authenticated;
grant all on public.wm_bridge_quotes to service_role;
revoke all on function public.wm_bridge_provider_inbox(uuid,uuid) from public,anon,authenticated;
revoke all on function public.wm_bridge_provider_action(uuid,uuid,uuid,text,jsonb,text,text) from public,anon,authenticated;
revoke all on function public.wm_bridge_customer_accept_quote(uuid,uuid,uuid,uuid,uuid,text,int,text,text) from public,anon,authenticated;
grant execute on function public.wm_bridge_provider_inbox(uuid,uuid) to service_role;
grant execute on function public.wm_bridge_provider_action(uuid,uuid,uuid,text,jsonb,text,text) to service_role;
grant execute on function public.wm_bridge_customer_accept_quote(uuid,uuid,uuid,uuid,uuid,text,int,text,text) to service_role;
