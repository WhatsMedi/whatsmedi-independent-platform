
begin;

create or replace function public.whatsmedi_pharmacy_publication_decide(
  p_account uuid,
  p_actor uuid,
  p_provider uuid,
  p_enable boolean,
  p_reason text
) returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare
  v_owner uuid;
  v_role text;
  v_profile public.whatsmedi_provider_activation_profiles%rowtype;
  v_path text;
begin
  if current_user <> 'service_role' and p_actor is distinct from auth.uid() then
    raise exception 'actor_scope_denied' using errcode='42501';
  end if;

  if nullif(trim(p_reason),'') is null then
    raise exception 'publication_reason_required' using errcode='22023';
  end if;

  select wp.user_id into v_owner
  from public.whatsmedi_providers wp
  where wp.account_id=p_account and wp.id=p_provider;

  if v_owner is null then
    raise exception 'provider_outside_account' using errcode='42501';
  end if;

  select pr.account_role::text into v_role
  from public.profiles pr
  where pr.account_id=p_account and pr.user_id=p_actor
  limit 1;

  select * into v_profile
  from public.whatsmedi_provider_activation_profiles
  where account_id=p_account and provider_id=p_provider and provider_type='PHARMACY'
  for update;

  if v_profile.provider_id is null then
    raise exception 'pharmacy_activation_required' using errcode='42501';
  end if;

  if p_enable then
    perform public.whatsmedi_require_operator(p_account,p_actor,false);

    if v_role not in ('owner','admin') then
      raise exception 'qualified_reviewer_required' using errcode='42501';
    end if;

    if p_actor=v_owner then
      raise exception 'provider_self_publication_denied' using errcode='42501';
    end if;

    if v_profile.verification_status <> 'verified' then
      raise exception 'verified_provider_required' using errcode='42501';
    end if;

    if v_profile.lifecycle_state='paused' then
      raise exception 'paused_provider_cannot_publish' using errcode='42501';
    end if;

    v_path:='/providers/pharmacies/public/'||p_provider::text;

    update public.whatsmedi_provider_activation_profiles
    set public_listing_enabled=true,
        private_presence_path=coalesce(private_presence_path,'/provider/'||p_provider::text),
        updated_at=now()
    where account_id=p_account and provider_id=p_provider;
  else
    if not (p_actor=v_owner or v_role in ('owner','admin')) then
      raise exception 'publication_disable_denied' using errcode='42501';
    end if;

    update public.whatsmedi_provider_activation_profiles
    set public_listing_enabled=false,
        updated_at=now()
    where account_id=p_account and provider_id=p_provider;

    v_path:=null;
  end if;

  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(
    p_account,
    gen_random_uuid()::text,
    case when p_enable then 'pharmacy.publication.enabled' else 'pharmacy.publication.disabled' end,
    jsonb_build_object(
      'actorId',p_actor,
      'providerId',p_provider,
      'reason',trim(p_reason),
      'publicPath',v_path,
      'regulatedServicesEnabled',v_profile.regulated_services_enabled
    )
  );

  return jsonb_build_object(
    'providerId',p_provider,
    'publicListingEnabled',p_enable,
    'publicPath',v_path,
    'regulatedServicesEnabled',v_profile.regulated_services_enabled
  );
end $$;

revoke all on function public.whatsmedi_pharmacy_publication_decide(uuid,uuid,uuid,boolean,text)
from public,anon,authenticated;

grant execute on function public.whatsmedi_pharmacy_publication_decide(uuid,uuid,uuid,boolean,text)
to service_role;

notify pgrst,'reload schema';
commit;

