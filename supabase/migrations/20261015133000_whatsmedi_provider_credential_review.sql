-- Additive, private credential-document and independent-review contract.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('provider-credentials-private','provider-credentials-private',false,5242880,array['application/pdf','image/png','image/jpeg']) on conflict(id) do nothing;
create table public.whatsmedi_provider_credential_documents (
 id uuid primary key default gen_random_uuid(), account_id uuid not null references public.accounts(id), provider_id uuid not null,
 credential_type text not null, storage_key text not null unique check(storage_key !~ '(^/|://|(^|/)[.][.](/|$))'),
 mime text not null check(mime in ('application/pdf','image/png','image/jpeg')), bytes integer not null check(bytes between 4 and 5242880), sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'),
 status text not null default 'pending_review' check(status in ('pending_review','approved','rejected','correction_requested','expired')),
 submitted_by uuid not null references auth.users(id), submitted_at timestamptz not null default now(), reviewed_by uuid references auth.users(id), reviewed_at timestamptz, reviewer_reason text,
 foreign key(account_id,provider_id) references public.whatsmedi_providers(account_id,id)
);
create unique index whatsmedi_provider_credential_current on public.whatsmedi_provider_credential_documents(provider_id,credential_type) where status in ('pending_review','approved','correction_requested');
alter table public.whatsmedi_provider_credentials add column if not exists review_status text not null default 'pending_review' check(review_status in ('pending_review','approved','rejected','correction_requested','expired'));
do $$ declare t text; begin foreach t in array array['provider_credential_documents'] loop execute format('alter table public.whatsmedi_%I enable row level security',t); execute format('revoke all on public.whatsmedi_%I from anon,authenticated',t); execute format('grant all on public.whatsmedi_%I to service_role',t); end loop; end $$;
create function public.whatsmedi_provider_credential_register(p_account uuid,p_actor uuid,p_provider uuid,p_type text,p_key text,p_mime text,p_bytes integer,p_sha256 text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare doc uuid;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,true);
 if not exists(select 1 from public.whatsmedi_providers where id=p_provider and account_id=p_account and user_id=p_actor) then raise exception 'Owned provider required' using errcode='42501'; end if;
 if p_key !~ ('^provider-credentials/'||p_account::text||'/'||p_provider::text||'/[a-f0-9-]+$') then raise exception 'Private provider-bound storage key required' using errcode='22023'; end if;
 insert into public.whatsmedi_provider_credential_documents(account_id,provider_id,credential_type,storage_key,mime,bytes,sha256,submitted_by)
 values(p_account,p_provider,p_type,p_key,p_mime,p_bytes,p_sha256,p_actor) returning id into doc;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,gen_random_uuid()::text,'provider.credential.uploaded',jsonb_build_object('actorId',p_actor,'documentId',doc,'providerId',p_provider,'credentialType',p_type,'storageKey',p_key));
 return jsonb_build_object('documentId',doc,'storageKey',p_key,'status','pending_review');
end $$;
revoke all on function public.whatsmedi_provider_credential_register(uuid,uuid,uuid,text,text,text,integer,text) from public,anon,authenticated;
grant execute on function public.whatsmedi_provider_credential_register(uuid,uuid,uuid,text,text,text,integer,text) to service_role;
create function public.whatsmedi_provider_credential_review(p_account uuid,p_actor uuid,p_document uuid,p_decision text,p_reason text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare doc public.whatsmedi_provider_credential_documents%rowtype; owner_id uuid; next_status text;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,false);
 if not exists(select 1 from public.profiles where account_id=p_account and user_id=p_actor and account_role::text in ('owner','admin')) then raise exception 'Qualified reviewer required' using errcode='42501'; end if;
 select * into doc from public.whatsmedi_provider_credential_documents where id=p_document and account_id=p_account for update;
 if doc.id is null then raise exception 'Credential document outside account' using errcode='42501'; end if;
 select user_id into owner_id from public.whatsmedi_providers where id=doc.provider_id and account_id=p_account;
 if owner_id=p_actor then raise exception 'Provider self-approval denied' using errcode='42501'; end if;
 if p_decision not in ('approve','reject','request_correction') or nullif(trim(p_reason),'') is null then raise exception 'Decision and reason required' using errcode='22023'; end if;
 next_status:=case p_decision when 'approve' then 'approved' when 'reject' then 'rejected' else 'correction_requested' end;
 update public.whatsmedi_provider_credential_documents set status=next_status,reviewed_by=p_actor,reviewed_at=now(),reviewer_reason=p_reason where id=doc.id;
 update public.whatsmedi_provider_credentials set review_status=next_status where account_id=p_account and provider_id=doc.provider_id and credential_type=doc.credential_type;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,gen_random_uuid()::text,'provider.credential.reviewed',jsonb_build_object('actorId',p_actor,'documentId',doc.id,'providerId',doc.provider_id,'decision',p_decision,'reason',p_reason));
 return jsonb_build_object('documentId',doc.id,'status',next_status,'reviewerId',p_actor);
end $$;
revoke all on function public.whatsmedi_provider_credential_review(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.whatsmedi_provider_credential_review(uuid,uuid,uuid,text,text) to service_role;
commit;
