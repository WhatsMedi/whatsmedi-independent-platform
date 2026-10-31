-- B1.3 forward-only correction. Preserves existing provider, credential and CareCircle history.
begin;

alter table public.whatsmedi_provider_activation_profiles
  add column if not exists verification_status text not null default 'pending_review'
    check (verification_status in ('pending_review','verified','suspended')),
  add column if not exists verification_decided_by uuid references auth.users(id),
  add column if not exists verification_decided_at timestamptz,
  add column if not exists verification_reason text;

alter table public.whatsmedi_provider_credential_documents
  drop constraint if exists whatsmedi_provider_credential_documents_status_check;
alter table public.whatsmedi_provider_credential_documents
  add constraint whatsmedi_provider_credential_documents_status_check
    check (status in ('pending_review','approved','rejected','correction_requested','expired','superseded'));

drop index if exists public.whatsmedi_provider_credential_current;
create unique index whatsmedi_provider_credential_current
  on public.whatsmedi_provider_credential_documents(provider_id,credential_type)
  where status in ('pending_review','approved');

create or replace function public.whatsmedi_provider_credential_register(p_account uuid,p_actor uuid,p_provider uuid,p_type text,p_key text,p_mime text,p_bytes integer,p_sha256 text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare doc uuid; previous public.whatsmedi_provider_credential_documents%rowtype;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,true);
 if not exists(select 1 from public.whatsmedi_providers where id=p_provider and account_id=p_account and user_id=p_actor) then raise exception 'Owned provider required' using errcode='42501'; end if;
 if p_key !~ ('^provider-credentials/'||p_account::text||'/'||p_provider::text||'/[a-f0-9-]+$') then raise exception 'Private provider-bound storage key required' using errcode='22023'; end if;
 select * into previous from public.whatsmedi_provider_credential_documents
   where account_id=p_account and provider_id=p_provider and credential_type=p_type
     and status in ('pending_review','correction_requested') for update;
 if previous.id is not null and previous.status='pending_review' then raise exception 'Credential already pending review' using errcode='23505'; end if;
 if previous.id is not null then
   update public.whatsmedi_provider_credential_documents set status='superseded' where id=previous.id;
 end if;
 insert into public.whatsmedi_provider_credential_documents(account_id,provider_id,credential_type,storage_key,mime,bytes,sha256,submitted_by)
 values(p_account,p_provider,p_type,p_key,p_mime,p_bytes,p_sha256,p_actor) returning id into doc;
 update public.whatsmedi_provider_credentials set review_status='pending_review'
   where account_id=p_account and provider_id=p_provider and credential_type=p_type;
 update public.whatsmedi_provider_activation_profiles set verification_status='pending_review',verification_decided_by=null,verification_decided_at=null,verification_reason=null,updated_at=now()
   where account_id=p_account and provider_id=p_provider and verification_status <> 'suspended';
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values
   (p_account,gen_random_uuid()::text,case when previous.id is null then 'provider.credential.uploaded' else 'provider.credential.resubmitted' end,
    jsonb_build_object('actorId',p_actor,'documentId',doc,'providerId',p_provider,'credentialType',p_type,'supersedesDocumentId',previous.id));
 return jsonb_build_object('documentId',doc,'storageKey',p_key,'status','pending_review','supersedesDocumentId',previous.id);
end $$;

create or replace function public.whatsmedi_provider_credential_review(p_account uuid,p_actor uuid,p_document uuid,p_decision text,p_reason text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare doc public.whatsmedi_provider_credential_documents%rowtype; owner_id uuid; next_status text;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,false);
 if not exists(select 1 from public.profiles where account_id=p_account and user_id=p_actor and account_role::text in ('owner','admin')) then raise exception 'Qualified reviewer required' using errcode='42501'; end if;
 select * into doc from public.whatsmedi_provider_credential_documents where id=p_document and account_id=p_account for update;
 if doc.id is null then raise exception 'Credential document outside account' using errcode='42501'; end if;
 if doc.status <> 'pending_review' then raise exception 'Pending credential document required' using errcode='22023'; end if;
 select user_id into owner_id from public.whatsmedi_providers where id=doc.provider_id and account_id=p_account;
 if owner_id=p_actor then raise exception 'Provider self-approval denied' using errcode='42501'; end if;
 if p_decision not in ('approve','reject','request_correction') or nullif(trim(p_reason),'') is null then raise exception 'Decision and reason required' using errcode='22023'; end if;
 next_status:=case p_decision when 'approve' then 'approved' when 'reject' then 'rejected' else 'correction_requested' end;
 update public.whatsmedi_provider_credential_documents set status=next_status,reviewed_by=p_actor,reviewed_at=now(),reviewer_reason=p_reason where id=doc.id;
 update public.whatsmedi_provider_credentials set review_status=next_status where account_id=p_account and provider_id=doc.provider_id and credential_type=doc.credential_type;
 update public.whatsmedi_provider_activation_profiles set verification_status='pending_review',verification_decided_by=null,verification_decided_at=null,verification_reason=null,updated_at=now()
   where account_id=p_account and provider_id=doc.provider_id and verification_status <> 'suspended';
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,gen_random_uuid()::text,'provider.credential.reviewed',jsonb_build_object('actorId',p_actor,'documentId',doc.id,'providerId',doc.provider_id,'decision',p_decision,'reason',p_reason));
 return jsonb_build_object('documentId',doc.id,'status',next_status,'reviewerId',p_actor);
end $$;

create function public.whatsmedi_provider_verification_decide(p_account uuid,p_actor uuid,p_provider uuid,p_required_credentials jsonb,p_decision text,p_reason text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare owner_id uuid; missing text[]; next_status text;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,false);
 if not exists(select 1 from public.profiles where account_id=p_account and user_id=p_actor and account_role::text in ('owner','admin')) then raise exception 'Qualified reviewer required' using errcode='42501'; end if;
 select user_id into owner_id from public.whatsmedi_providers where id=p_provider and account_id=p_account;
 if owner_id is null then raise exception 'Provider outside account' using errcode='42501'; end if;
 if owner_id=p_actor then raise exception 'Provider self-verification denied' using errcode='42501'; end if;
 if p_decision not in ('verify','suspend') or nullif(trim(p_reason),'') is null then raise exception 'Verification decision and reason required' using errcode='22023'; end if;
 if p_decision='verify' then
   if jsonb_typeof(p_required_credentials) <> 'array' or jsonb_array_length(p_required_credentials)=0 then raise exception 'Required credentials contract unavailable' using errcode='22023'; end if;
   if exists(select 1 from public.whatsmedi_provider_activation_profiles where account_id=p_account and provider_id=p_provider and lifecycle_state='paused') then raise exception 'Paused provider cannot be verified' using errcode='42501'; end if;
   select array_agg(required.credential_type) into missing from jsonb_array_elements_text(p_required_credentials) required(credential_type)
     where not exists(select 1 from public.whatsmedi_provider_credential_documents doc where doc.account_id=p_account and doc.provider_id=p_provider and doc.credential_type=required.credential_type and doc.status='approved');
   if missing is not null then raise exception 'All required credentials must be independently approved' using errcode='42501'; end if;
   next_status:='verified';
 else next_status:='suspended'; end if;
 update public.whatsmedi_provider_activation_profiles set verification_status=next_status,verification_decided_by=p_actor,verification_decided_at=now(),verification_reason=p_reason,updated_at=now()
   where account_id=p_account and provider_id=p_provider;
 if not found then raise exception 'Activation profile required' using errcode='22023'; end if;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,gen_random_uuid()::text,'provider.verification.'||next_status,jsonb_build_object('actorId',p_actor,'providerId',p_provider,'reason',p_reason));
 return jsonb_build_object('providerId',p_provider,'verificationStatus',next_status,'publicListingEnabled',false,'regulatedServicesEnabled',false);
end $$;

create or replace function public.whatsmedi_care_circle_invite(p_account uuid,p_actor uuid,p_circle uuid,p_target uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare target_account uuid; invite uuid;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,true);
 if not exists(select 1 from public.whatsmedi_care_circles where id=p_circle and owner_account_id=p_account and owner_provider_id in (select id from public.whatsmedi_providers where account_id=p_account and user_id=p_actor)) then raise exception 'CareCircle owner required' using errcode='42501'; end if;
 select account_id into target_account from public.whatsmedi_providers where id=p_target;
 if target_account is null or target_account=p_account then raise exception 'Independent eligible provider required' using errcode='22023'; end if;
 if not exists(select 1 from public.whatsmedi_provider_activation_profiles where account_id=target_account and provider_id=p_target and verification_status='verified' and lifecycle_state <> 'paused') then raise exception 'Explicit provider verification required' using errcode='42501'; end if;
 if exists(select 1 from public.whatsmedi_care_circle_memberships where care_circle_id=p_circle and member_provider_id=p_target and left_at is null) then raise exception 'Provider is already a member' using errcode='23505'; end if;
 insert into public.whatsmedi_care_circle_invitations(care_circle_id,invited_account_id,invited_provider_id,invited_by) values(p_circle,target_account,p_target,p_actor) returning id into invite;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,gen_random_uuid()::text,'carecircle.invited',jsonb_build_object('actorId',p_actor,'careCircleId',p_circle,'targetProviderId',p_target,'invitationId',invite));
 return jsonb_build_object('invitationId',invite,'status','pending');
end $$;

revoke all on function public.whatsmedi_provider_credential_register(uuid,uuid,uuid,text,text,text,integer,text) from public,anon,authenticated;
revoke all on function public.whatsmedi_provider_credential_review(uuid,uuid,uuid,text,text) from public,anon,authenticated;
revoke all on function public.whatsmedi_provider_verification_decide(uuid,uuid,uuid,jsonb,text,text) from public,anon,authenticated;
revoke all on function public.whatsmedi_care_circle_invite(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.whatsmedi_provider_credential_register(uuid,uuid,uuid,text,text,text,integer,text) to service_role;
grant execute on function public.whatsmedi_provider_credential_review(uuid,uuid,uuid,text,text) to service_role;
grant execute on function public.whatsmedi_provider_verification_decide(uuid,uuid,uuid,jsonb,text,text) to service_role;
grant execute on function public.whatsmedi_care_circle_invite(uuid,uuid,uuid,uuid) to service_role;
commit;
