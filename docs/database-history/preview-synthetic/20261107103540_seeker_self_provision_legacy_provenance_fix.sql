
create or replace function public.whatsmedi_seeker_person_provision_self(
  p_account uuid,
  p_actor uuid,
  p_key text,
  p_purpose text,
  p_consent_version text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_prior public.whatsmedi_seeker_person_provision_commands%rowtype;
  v_binding public.whatsmedi_seeker_person_bindings%rowtype;
  v_person uuid;
  v_legacy_people uuid[];
  v_result jsonb;
  v_reused_legacy boolean:=false;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  if p_account is null or p_actor is null
    or p_key is null or length(p_key) not between 8 and 200
    or p_purpose not in (
      'clinical_conversation','health_assessment','medication_action',
      'appointment_booking','diagnostic_action','care_coordination','follow_up'
    )
    or p_consent_version is null
    or length(trim(p_consent_version)) not between 1 and 160 then
    raise exception 'Invalid seeker person provisioning command' using errcode='22023';
  end if;

  if not exists(
    select 1 from public.profiles
    where account_id=p_account and user_id=p_actor
  ) then
    raise exception 'Authenticated account membership required' using errcode='42501';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('seeker-person-provision:'||p_account::text||':'||p_actor::text,0)
  );

  select * into v_prior
  from public.whatsmedi_seeker_person_provision_commands
  where account_id=p_account and user_id=p_actor and command_key=p_key;

  if found then
    if v_prior.purpose<>p_purpose
       or v_prior.consent_version<>trim(p_consent_version) then
      raise exception 'Seeker person provisioning idempotency key conflict' using errcode='23505';
    end if;
    return v_prior.result||jsonb_build_object('replayed',true);
  end if;

  select * into v_binding
  from public.whatsmedi_seeker_person_bindings
  where account_id=p_account
    and user_id=p_actor
    and relationship='self'
    and status='active'
  for update;

  if found then
    v_person:=v_binding.person_id;
  else
    select array_agg(distinct a.person_id order by a.person_id)
    into v_legacy_people
    from public.whatsmedi_person_authorizations a
    join public.whatsmedi_person_accounts pa
      on pa.account_id=a.account_id
     and pa.person_id=a.person_id
     and pa.status='active'
    where a.account_id=p_account
      and a.actor_type='patient'
      and a.actor_id=p_actor::text
      and a.relationship='self';

    if cardinality(v_legacy_people)=1 then
      v_person:=v_legacy_people[1];
      v_reused_legacy:=true;
    else
      insert into public.whatsmedi_persons default values returning id into v_person;
      insert into public.whatsmedi_person_accounts(account_id,person_id,status)
      values(p_account,v_person,'active');
    end if;

    insert into public.whatsmedi_seeker_person_bindings(
      account_id,user_id,person_id,relationship,provenance,consent_version,created_by
    )
    values(
      p_account,p_actor,v_person,'self','authenticated_seeker_binding',
      trim(p_consent_version),p_actor
    )
    returning * into v_binding;

    insert into public.whatsmedi_seeker_person_binding_audit(
      binding_id,account_id,user_id,person_id,purpose,event,metadata
    )
    values(
      v_binding.id,p_account,p_actor,v_person,p_purpose,'provisioned',
      jsonb_build_object(
        'relationshipVersion',v_binding.version,
        'consentVersion',trim(p_consent_version),
        'legacyPersonReused',v_reused_legacy
      )
    );
  end if;

  insert into public.whatsmedi_person_authorizations(
    account_id,person_id,actor_type,actor_id,purpose,relationship,status,
    granted_at,expires_at
  )
  values(
    p_account,v_person,'patient',p_actor::text,p_purpose,'self','active',now(),null
  )
  on conflict(account_id,person_id,actor_type,actor_id,purpose)
  do update set
    relationship='self',
    status='active',
    granted_at=now(),
    expires_at=null,
    updated_at=now();

  v_result:=jsonb_build_object(
    'accountId',p_account,
    'actorUserId',p_actor,
    'personId',v_person,
    'relationship','self',
    'permittedScopes',jsonb_build_array(),
    'consent',jsonb_build_object(
      'purpose',p_purpose,'status','active','expiresAt',null
    ),
    'provenance','authenticated_seeker_binding',
    'relationshipVersion',v_binding.version,
    'bindingVersion',v_binding.version,
    'legacyPersonReused',v_reused_legacy,
    'replayed',false
  );

  insert into public.whatsmedi_seeker_person_provision_commands(
    account_id,user_id,command_key,purpose,consent_version,result
  )
  values(p_account,p_actor,p_key,p_purpose,trim(p_consent_version),v_result);

  insert into public.whatsmedi_seeker_person_binding_audit(
    binding_id,account_id,user_id,person_id,purpose,event,metadata
  )
  values(
    v_binding.id,p_account,p_actor,v_person,p_purpose,'purpose_authorized',
    jsonb_build_object(
      'consentVersion',trim(p_consent_version),
      'relationshipVersion',v_binding.version,
      'regrant',true,
      'legacyPersonReused',v_reused_legacy
    )
  );

  return v_result;
end;
$$;

revoke execute on function public.whatsmedi_seeker_person_provision_self(uuid,uuid,text,text,text)
from public, anon, authenticated;
grant execute on function public.whatsmedi_seeker_person_provision_self(uuid,uuid,text,text,text)
to service_role;

