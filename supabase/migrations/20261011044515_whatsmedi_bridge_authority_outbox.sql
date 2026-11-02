-- Additive, isolated bridge namespace. No legacy Pharmacy domain table is renamed/replayed.
-- Sensitive bytes remain private/quarantined. All functions are server-only.
create table public.wm_bridge_bindings (
 id uuid primary key, account_id uuid not null references public.accounts(id),
 provider_id uuid not null references public.whatsmedi_providers(id), branch_id text not null,
 issuer text not null, waba_id text not null, phone_number_id text not null,
 secret_ref text not null check(secret_ref ~ '^WHATSMEDI_BRIDGE_KEY_[A-Z0-9_]+$'),
 active boolean not null default false, unique(issuer,waba_id,phone_number_id), unique(id,account_id),
 review_user_id uuid references auth.users(id),review_credential_reference text,
 review_verified_by uuid references auth.users(id),review_expires_at timestamptz
);
create table public.wm_bridge_grants (
 id uuid primary key, binding_id uuid not null references public.wm_bridge_bindings(id),
 account_id uuid not null, customer_id uuid not null references auth.users(id), person_id uuid not null,
 request_id uuid not null, session_hash text not null, token_hash text not null,
 expires_at timestamptz not null, used_at timestamptz,
 foreign key(account_id,person_id) references public.whatsmedi_person_accounts(account_id,person_id),
 foreign key(binding_id,account_id) references public.wm_bridge_bindings(id,account_id)
);
create table public.wm_bridge_documents (
 id uuid primary key, grant_id uuid not null unique references public.wm_bridge_grants(id),
 account_id uuid not null, customer_id uuid not null, person_id uuid not null, request_id uuid not null,
 storage_path text not null unique, mime_type text not null, byte_size int not null check(byte_size between 1 and 6291456),
 sha256 text not null, scan_state text not null default 'QUARANTINED' check(scan_state in('QUARANTINED','CLEAN','REJECTED')),
 scanner_reference text, attached_at timestamptz,
 check(scan_state<>'CLEAN' or scanner_reference is not null)
);
create table public.wm_bridge_requests (
 id uuid primary key, binding_id uuid not null references public.wm_bridge_bindings(id),
 account_id uuid not null, customer_id uuid not null, person_id uuid not null, client_key text not null,
 fingerprint text not null, payload jsonb not null, created_at timestamptz not null default now(),
 unique(account_id,customer_id,client_key), foreign key(binding_id,account_id) references public.wm_bridge_bindings(id,account_id)
);
create table public.wm_bridge_product_rules (
 catalogue_id text primary key, classification text not null check(classification in('ALLOWED','PROHIBITED')),
 source_reference text not null check(length(trim(source_reference))>0), valid_until timestamptz not null,
 prescription_required boolean not null default true
);
create table public.wm_bridge_outbox (
 id uuid primary key default gen_random_uuid(), binding_id uuid not null references public.wm_bridge_bindings(id),
 account_id uuid not null, event_id text not null, request_id uuid not null, sequence int not null check(sequence>0),
 state text not null check(state in('REQUESTED','QUOTED','ORDERED','FULFILMENT','COMPLETED','EXCEPTION')),
 fingerprint text not null, payload jsonb not null, status text not null default 'PENDING' check(status in('PENDING','PROCESSING','DONE','DEAD')),
 attempts int not null default 0, available_at timestamptz not null default now(), lease_id uuid, leased_until timestamptz,
 last_error text, unique(binding_id,event_id), foreign key(binding_id,account_id) references public.wm_bridge_bindings(id,account_id)
);
create table public.wm_bridge_projection (
 binding_id uuid not null references public.wm_bridge_bindings(id), request_id uuid not null,
 account_id uuid not null, sequence int not null, state text not null, event_id text not null,
 primary key(binding_id,request_id), foreign key(binding_id,account_id) references public.wm_bridge_bindings(id,account_id)
);
-- Structured unique timeline/receipt: no clinical bytes, medicine names or phone numbers.
create table public.wm_bridge_timeline (
 binding_id uuid not null, event_id text not null, account_id uuid not null, request_id uuid not null,
 state text not null, sequence int not null, occurred_at timestamptz not null default now(),
 primary key(binding_id,event_id), foreign key(binding_id,account_id) references public.wm_bridge_bindings(id,account_id)
);
create or replace function public.wm_bridge_customer_person(p_account uuid,p_customer uuid)
-- Only this narrow, server-only identity resolver reads protected auth.users.
-- Do not grant service_role direct access to the Auth schema.
returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare people uuid[];
begin
 select array_agg(distinct i.person_id) into people from auth.users u
 join public.profiles p on p.user_id=u.id and p.account_id=p_account
 join public.whatsmedi_whatsapp_identities i on i.account_id=p_account and i.status='active'
  and regexp_replace(i.phone_number,'[^0-9]','','g')=regexp_replace(u.phone,'[^0-9]','','g')
 join public.whatsmedi_person_accounts pa on pa.account_id=p_account and pa.person_id=i.person_id and pa.status='active'
 join public.whatsmedi_person_authorizations a on a.account_id=p_account and a.person_id=i.person_id
  and a.actor_type='patient' and a.actor_id in(p_customer::text,i.person_id::text) and a.relationship='self'
  and a.purpose='medication_action' and a.status='active' and a.granted_at<=now() and (a.expires_at is null or a.expires_at>now())
 where u.id=p_customer and u.phone_confirmed_at is not null and nullif(u.phone,'') is not null;
 if cardinality(people)<>1 or people is null then raise exception 'customer_consent_denied' using errcode='42501'; end if;
 return people[1];
end $$;
create or replace function public.wm_bridge_authorize(p_account uuid,p_customer uuid,p_person uuid,p_binding uuid)
returns void language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
 if not exists(select 1 from public.wm_bridge_bindings b join public.whatsmedi_providers p on p.id=b.provider_id
  where b.id=p_binding and b.account_id=p_account and b.active and p.account_id=p_account and p.active
  and p.participation_status='active' and p.professional_verification='verified'
  and exists(select 1 from public.whatsmedi_provider_clinics pc join public.whatsmedi_clinics c on c.id=pc.clinic_id
   join public.whatsmedi_organisations o on o.id=c.organisation_id
   where pc.provider_id=p.id and pc.account_id=p_account and c.account_id=p_account and o.account_id=p_account and o.provider_type='PHARMACY')
  and p.mobile_verified_at is not null
  and nullif(trim(p.participation_reference),'') is not null and nullif(trim(p.verification_reference),'') is not null
  and p.verification_actor is not null and p.verification_actor<>p.user_id and p.verification_expires_at>now()
  and exists(select 1 from public.profiles where user_id=p.user_id and account_id=p_account and account_role::text in('owner','admin','agent')))
 then raise exception 'binding_denied' using errcode='42501'; end if;
 if public.wm_bridge_customer_person(p_account,p_customer) is distinct from p_person
 then raise exception 'customer_consent_denied' using errcode='42501'; end if;
end $$;
create or replace function public.wm_bridge_issue_grant(p_grant jsonb)
returns void language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
 perform public.wm_bridge_authorize((p_grant->>'accountId')::uuid,(p_grant->>'customerId')::uuid,(p_grant->>'personId')::uuid,(p_grant->>'bindingId')::uuid);
 if (p_grant->>'expiresAt')::timestamptz<=now() or (p_grant->>'expiresAt')::timestamptz>now()+interval '15 minutes'
 then raise exception 'invalid_grant_expiry' using errcode='22023'; end if;
 insert into public.wm_bridge_grants values((p_grant->>'id')::uuid,(p_grant->>'bindingId')::uuid,(p_grant->>'accountId')::uuid,
 (p_grant->>'customerId')::uuid,(p_grant->>'personId')::uuid,(p_grant->>'requestId')::uuid,p_grant->>'sessionHash',p_grant->>'tokenHash',(p_grant->>'expiresAt')::timestamptz,null);
end $$;
create or replace function public.wm_bridge_reserve_upload(p_id uuid,p_account uuid,p_customer uuid,p_person uuid,p_session text,p_token_hash text,p_document jsonb)
returns void language plpgsql security invoker set search_path=pg_catalog,public as $$
declare g public.wm_bridge_grants%rowtype;
begin
 select * into g from public.wm_bridge_grants where id=p_id for update;
 if not found or g.account_id<>p_account or g.customer_id<>p_customer or g.person_id<>p_person or g.session_hash<>p_session
 or g.token_hash<>p_token_hash or g.used_at is not null or g.expires_at<=now() then raise exception 'upload_denied' using errcode='42501'; end if;
 perform public.wm_bridge_authorize(g.account_id,g.customer_id,g.person_id,g.binding_id);
 update public.wm_bridge_grants set used_at=now() where id=g.id;
 insert into public.wm_bridge_documents(id,grant_id,account_id,customer_id,person_id,request_id,storage_path,mime_type,byte_size,sha256)
 values((p_document->>'id')::uuid,g.id,g.account_id,g.customer_id,g.person_id,g.request_id,p_document->>'storagePath',p_document->>'mime',
 (p_document->>'size')::int,p_document->>'sha256');
end $$;
create or replace function public.wm_bridge_submit(p_request jsonb,p_documents uuid[],p_session text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare r public.wm_bridge_requests%rowtype; d public.wm_bridge_documents%rowtype; item text;
 account uuid:=(p_request->>'accountId')::uuid; customer uuid:=(p_request->>'customerId')::uuid;
 person uuid:=(p_request->>'personId')::uuid; binding uuid:=(p_request->>'bindingId')::uuid; request uuid:=(p_request->>'id')::uuid;
 delivery_status text;
begin
 perform public.wm_bridge_authorize(account,customer,person,binding);
 perform pg_advisory_xact_lock(hashtextextended(account::text||customer::text||(p_request->>'clientKey'),0));
 select * into r from public.wm_bridge_requests where account_id=account and customer_id=customer and client_key=p_request->>'clientKey';
 if found then
  if r.fingerprint<>p_request->>'fingerprint' then raise exception 'idempotency_conflict' using errcode='23505'; end if;
  select status into delivery_status from public.wm_bridge_outbox where binding_id=r.binding_id and event_id=r.id::text;
  return jsonb_build_object('requestId',r.id,'status',coalesce(delivery_status,'UNRESOLVED'),'duplicate',true,'ok',delivery_status='DONE','accepted',delivery_status in('PENDING','PROCESSING','DONE'));
 end if;
 if cardinality(p_documents)<> (select count(distinct x) from unnest(p_documents) x) then raise exception 'duplicate_documents' using errcode='22023'; end if;
 if jsonb_array_length(p_request->'items')=0 and cardinality(p_documents)=0 then raise exception 'request_empty' using errcode='22023'; end if;
 for item in select jsonb_array_elements_text(p_request->'items') loop
  if not exists(select 1 from public.wm_bridge_product_rules where catalogue_id=item and classification='ALLOWED' and valid_until>now())
  then raise exception 'product_compliance_hold' using errcode='42501'; end if;
  if exists(select 1 from public.wm_bridge_product_rules where catalogue_id=item and prescription_required)
   and cardinality(p_documents)=0 then raise exception 'prescription_required' using errcode='42501'; end if;
 end loop;
 for d in select * from public.wm_bridge_documents where id=any(p_documents) for update loop
  if d.account_id<>account or d.customer_id<>customer or d.person_id<>person or d.request_id<>request or d.scan_state<>'CLEAN' or d.attached_at is not null
  or not exists(select 1 from public.wm_bridge_grants g where g.id=d.grant_id and g.session_hash=p_session and g.binding_id=binding)
  then raise exception 'document_denied' using errcode='42501'; end if;
 end loop;
 if cardinality(p_documents)<>(select count(*) from public.wm_bridge_documents where id=any(p_documents)) then raise exception 'document_denied' using errcode='42501'; end if;
 insert into public.wm_bridge_requests values(request,binding,account,customer,person,p_request->>'clientKey',p_request->>'fingerprint',p_request->'payload',now());
 update public.wm_bridge_documents set attached_at=now() where id=any(p_documents);
 insert into public.wm_bridge_outbox(binding_id,account_id,event_id,request_id,sequence,state,fingerprint,payload)
 values(binding,account,request::text,request,1,'REQUESTED',p_request->>'fingerprint','{}');
 return jsonb_build_object('requestId',request,'status','QUEUED','duplicate',false);
end $$;
create table public.wm_bridge_reviews(
 binding_id uuid not null references public.wm_bridge_bindings(id),request_id uuid not null references public.wm_bridge_requests(id),
 reviewer_id uuid not null references auth.users(id),credential_reference text not null,reviewed_at timestamptz not null default now(),
 primary key(binding_id,request_id)
);
create or replace function public.wm_bridge_review(p_account uuid,p_actor uuid,p_request uuid)
returns void language plpgsql security invoker set search_path=pg_catalog,public as $$
declare req public.wm_bridge_requests%rowtype; b public.wm_bridge_bindings%rowtype;
begin
 select * into req from public.wm_bridge_requests where id=p_request and account_id=p_account;
 if not found then raise exception 'review_request_denied' using errcode='42501'; end if;
 perform public.wm_bridge_authorize(req.account_id,req.customer_id,req.person_id,req.binding_id);
 select * into b from public.wm_bridge_bindings where id=req.binding_id;
 if b.review_user_id is distinct from p_actor or b.review_verified_by is null or b.review_verified_by=p_actor or
 b.review_expires_at is null or b.review_expires_at<=now() or nullif(trim(b.review_credential_reference),'') is null or
 not exists(select 1 from public.profiles where user_id=p_actor and account_id=p_account and account_role::text in('owner','admin','agent'))
 then raise exception 'qualified_pharmacist_required' using errcode='42501'; end if;
 insert into public.wm_bridge_reviews values(b.id,req.id,p_actor,b.review_credential_reference,now()) on conflict(binding_id,request_id) do nothing;
end $$;
create or replace function public.wm_bridge_enqueue(p_binding uuid,p_event jsonb,p_fingerprint text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare b public.wm_bridge_bindings%rowtype; old public.wm_bridge_outbox%rowtype;
begin
 select * into b from public.wm_bridge_bindings where id=p_binding and active;
 if not found then raise exception 'binding_denied' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_binding::text||(p_event->>'eventId'),0));
 select * into old from public.wm_bridge_outbox where binding_id=p_binding and event_id=p_event->>'eventId';
 if found then
  if old.fingerprint<>p_fingerprint then raise exception 'event_conflict' using errcode='23505'; end if;
  return jsonb_build_object('status',old.status,'duplicate',true);
 end if;
 insert into public.wm_bridge_outbox(binding_id,account_id,event_id,request_id,sequence,state,fingerprint,payload)
 values(b.id,b.account_id,p_event->>'eventId',(p_event->>'requestId')::uuid,(p_event->>'sequence')::int,p_event->>'state',''||p_fingerprint,'{}');
 return jsonb_build_object('status','PENDING','duplicate',false);
end $$;
create or replace function public.wm_bridge_claim(p_account uuid)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare row public.wm_bridge_outbox%rowtype;
begin
 update public.wm_bridge_outbox set status='DEAD',lease_id=null,leased_until=null,last_error='attempts_exhausted'
 where account_id=p_account and attempts>=5 and status='PROCESSING' and leased_until<=now();
 select * into row from public.wm_bridge_outbox where account_id=p_account and attempts<5 and available_at<=now()
 and (status='PENDING' or (status='PROCESSING' and leased_until<=now())) order by available_at,id for update skip locked limit 1;
 if not found then return null; end if;
 update public.wm_bridge_outbox set status='PROCESSING',attempts=attempts+1,lease_id=gen_random_uuid(),leased_until=now()+interval '60 seconds'
 where id=row.id returning * into row;
 return to_jsonb(row);
end $$;
-- Operational metadata only; generic CRM primitives remain industry-neutral.
alter table public.contact_notes add column if not exists integration_event_key text;
create unique index if not exists contact_notes_integration_event_unique on public.contact_notes(account_id,integration_event_key) where integration_event_key is not null;
create table public.wm_bridge_crm_links(
 binding_id uuid not null, request_id uuid not null, account_id uuid not null,
 contact_id uuid not null references public.contacts(id), deal_id uuid not null references public.deals(id),
 primary key(binding_id,request_id), foreign key(binding_id,account_id) references public.wm_bridge_bindings(id,account_id)
);
create or replace function public.wm_bridge_finish(p_id uuid,p_account uuid,p_lease uuid)
returns void language plpgsql security invoker set search_path=pg_catalog,public as $$
declare e public.wm_bridge_outbox%rowtype; prior public.wm_bridge_projection%rowtype; ordinal int; priorordinal int;
 req public.wm_bridge_requests%rowtype; contact uuid; audituser uuid; pipeline uuid; stage uuid; deal uuid;
begin
 select * into e from public.wm_bridge_outbox where id=p_id and account_id=p_account for update;
 if not found or e.status<>'PROCESSING' or e.lease_id<>p_lease or e.leased_until<=now() then raise exception 'lease_denied' using errcode='42501'; end if;
 if not exists(select 1 from public.wm_bridge_bindings where id=e.binding_id and account_id=p_account and active) then raise exception 'binding_denied' using errcode='42501'; end if;
 select * into req from public.wm_bridge_requests where id=e.request_id and account_id=p_account and binding_id=e.binding_id;
 if not found then raise exception 'canonical_request_required' using errcode='42501'; end if;
 perform public.wm_bridge_authorize(req.account_id,req.customer_id,req.person_id,req.binding_id);
 if e.state not in('REQUESTED','EXCEPTION') and not exists(
  select 1 from public.wm_bridge_reviews r join public.wm_bridge_bindings b on b.id=r.binding_id
  join public.profiles p on p.user_id=r.reviewer_id and p.account_id=p_account
  where r.binding_id=e.binding_id and r.request_id=e.request_id and r.reviewer_id=b.review_user_id
  and b.review_verified_by is not null and b.review_verified_by<>r.reviewer_id
  and b.review_expires_at>now() and r.credential_reference=b.review_credential_reference and p.account_role::text in('owner','admin','agent'))
 then raise exception 'qualified_pharmacist_review_required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(e.binding_id::text||e.request_id::text,0));
 select * into prior from public.wm_bridge_projection where binding_id=e.binding_id and request_id=e.request_id;
 ordinal:=array_position(array['REQUESTED','QUOTED','ORDERED','FULFILMENT','COMPLETED'],e.state);
 if found then
  priorordinal:=array_position(array['REQUESTED','QUOTED','ORDERED','FULFILMENT','COMPLETED'],prior.state);
  if e.sequence<>prior.sequence+1 or prior.state in('COMPLETED','EXCEPTION') or
    (e.state<>'EXCEPTION' and (ordinal is null or ordinal<>priorordinal+1))
  then raise exception 'invalid_event_transition' using errcode='22023'; end if;
 elsif e.sequence<>1 or e.state<>'REQUESTED' then raise exception 'initial_request_required' using errcode='22023'; end if;
 select wacrm_contact_id into contact from public.whatsmedi_wacrm_contact_mappings where account_id=p_account and person_id=req.person_id limit 1;
 select user_id into audituser from public.profiles where account_id=p_account and account_role::text in('owner','admin') order by user_id limit 1;
 if contact is null or audituser is null then raise exception 'canonical_crm_context_required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_account::text||'wm_bridge_crm',0));
 select id into pipeline from public.pipelines where account_id=p_account and name='WhatsMedi Pharmacy' order by id limit 1;
 if pipeline is null then insert into public.pipelines(account_id,user_id,name) values(p_account,audituser,'WhatsMedi Pharmacy') returning id into pipeline; end if;
 select id into stage from public.pipeline_stages where pipeline_id=pipeline and name=e.state order by id limit 1;
 if stage is null then insert into public.pipeline_stages(pipeline_id,name,position,color) values(pipeline,e.state,coalesce(ordinal,6),'#25D366') returning id into stage; end if;
 select deal_id into deal from public.wm_bridge_crm_links where binding_id=e.binding_id and request_id=e.request_id;
 if deal is null then
  insert into public.deals(account_id,user_id,pipeline_id,stage_id,contact_id,title,value,currency,status) values(p_account,audituser,pipeline,stage,contact,'Request '||e.request_id,0,'INR','open') returning id into deal;
  insert into public.wm_bridge_crm_links values(e.binding_id,e.request_id,p_account,contact,deal);
 else update public.deals set stage_id=stage,status=case when e.state='COMPLETED' then 'won' when e.state='EXCEPTION' then 'lost' else 'open' end where id=deal and account_id=p_account; end if;
 insert into public.contact_notes(account_id,user_id,contact_id,note_text,integration_event_key)
 values(p_account,audituser,contact,'Request '||e.request_id||' state '||e.state,e.binding_id::text||':'||e.event_id);
 insert into public.wm_bridge_projection values(e.binding_id,e.request_id,e.account_id,e.sequence,e.state,e.event_id)
 on conflict(binding_id,request_id) do update set sequence=excluded.sequence,state=excluded.state,event_id=excluded.event_id;
 insert into public.wm_bridge_timeline(binding_id,event_id,account_id,request_id,state,sequence) values(e.binding_id,e.event_id,e.account_id,e.request_id,e.state,e.sequence);
 update public.wm_bridge_outbox set status='DONE',lease_id=null,leased_until=null,last_error=null where id=e.id;
end $$;
create or replace function public.wm_bridge_fail(p_id uuid,p_account uuid,p_lease uuid,p_error text)
returns void language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
 update public.wm_bridge_outbox set status=case when attempts>=5 then 'DEAD' else 'PENDING' end,
 available_at=now()+make_interval(secs=>least(300,power(2,attempts)::int)),lease_id=null,leased_until=null,last_error=left(p_error,80)
 where id=p_id and account_id=p_account and status='PROCESSING' and lease_id=p_lease and leased_until>now();
 if not found then raise exception 'lease_denied' using errcode='42501'; end if;
end $$;
do $$ declare t text; fn record; begin
 foreach t in array array['wm_bridge_bindings','wm_bridge_grants','wm_bridge_documents','wm_bridge_requests','wm_bridge_product_rules','wm_bridge_outbox','wm_bridge_projection','wm_bridge_timeline','wm_bridge_crm_links','wm_bridge_reviews'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant all on public.%I to service_role',t);
 end loop;
 for fn in select oid::regprocedure as signature from pg_proc where pronamespace='public'::regnamespace and proname like 'wm_bridge_%' loop
  execute format('revoke all on function %s from public,anon,authenticated',fn.signature);
  execute format('grant execute on function %s to service_role',fn.signature);
 end loop;
end $$;
do $$ begin
 if exists(select 1 from storage.buckets where id='whatsmedi-bridge-quarantine' and public) then raise exception 'unsafe_existing_quarantine_bucket'; end if;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('whatsmedi-bridge-quarantine','whatsmedi-bridge-quarantine',false,6291456,array['image/jpeg','image/png','application/pdf']) on conflict(id) do nothing;
