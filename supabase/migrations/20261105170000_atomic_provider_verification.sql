-- Keep provider authority and activation verification state consistent.
begin;

create or replace function public.whatsmedi_provider_verification_decide(
  p_account uuid,p_actor uuid,p_provider uuid,p_required_credentials jsonb,p_decision text,p_reason text
) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare owner_id uuid; missing text[]; next_status text;
begin
  perform public.whatsmedi_require_operator(p_account,p_actor,false);
  if not exists(select 1 from public.profiles where account_id=p_account and user_id=p_actor and account_role::text in ('owner','admin')) then raise exception 'Qualified reviewer required' using errcode='42501'; end if;
  select user_id into owner_id from public.whatsmedi_providers where id=p_provider and account_id=p_account for update;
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
    update public.whatsmedi_providers set professional_verification='verified', verification_reference=p_reason, verification_actor=p_actor, verification_expires_at=now()+interval '1 day' where id=p_provider and account_id=p_account;
  else
    next_status:='suspended';
    update public.whatsmedi_providers set professional_verification='not_verified' where id=p_provider and account_id=p_account;
  end if;
  update public.whatsmedi_provider_activation_profiles set verification_status=next_status,verification_decided_by=p_actor,verification_decided_at=now(),verification_reason=p_reason,updated_at=now() where account_id=p_account and provider_id=p_provider;
  if not found then raise exception 'Activation profile required' using errcode='22023'; end if;
  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,gen_random_uuid()::text,'provider.verification.'||next_status,jsonb_build_object('actorId',p_actor,'providerId',p_provider,'reason',p_reason));
  return jsonb_build_object('providerId',p_provider,'verificationStatus',next_status,'publicListingEnabled',false,'regulatedServicesEnabled',false);
end $$;

commit;
