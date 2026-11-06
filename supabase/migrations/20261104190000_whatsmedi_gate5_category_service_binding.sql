-- Local-only, forward-only Gate 5 category/service binding.
--
-- This follows the checksum-pinned provider-request-actions migration. It
-- deliberately does not amend that applied contract. A future remote release
-- needs its own checksum, preflight, and authorization.
begin;

-- These codes are policy identifiers, not public listing, commerce, clinical,
-- or transport activation. An unknown code cannot become authority.
insert into public.whatsmedi_provider_types(code, label) values
  ('OPTICAL_PRACTICE', 'Optical practice'),
  ('OPTOMETRIST', 'Optometrist'),
  ('SPECIALTY_CARE', 'Specialty care')
on conflict (code) do nothing;

create table if not exists public.whatsmedi_provider_category_service_policies (
  id uuid primary key default gen_random_uuid(),
  provider_type text not null references public.whatsmedi_provider_types(code),
  canonical_service_id text not null
    check (canonical_service_id ~ '^[a-z][a-z0-9_]{2,79}$'),
  specialty_code text
    check (specialty_code is null or specialty_code ~ '^[a-z][a-z0-9_]{2,79}$'),
  policy_version integer not null check (policy_version > 0),
  allowed_actions text[] not null
    check (
      cardinality(allowed_actions) > 0
      and allowed_actions <@ array[
        'ACCEPT', 'REJECT', 'REQUEST_CLARIFICATION', 'UPDATE_STATUS', 'COMPLETE'
      ]::text[]
    ),
  consent_purpose text not null check (consent_purpose = 'appointment_booking'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists whatsmedi_provider_category_service_policy_key
  on public.whatsmedi_provider_category_service_policies(
    provider_type, canonical_service_id, coalesce(specialty_code, ''), policy_version
  );

-- Runtime policy rows are append-only. A policy revision is a new row, so a
-- binding can always show exactly which version authorized an action.
create or replace function public.whatsmedi_provider_category_policy_append_only()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  raise exception 'Category policy revisions are append-only' using errcode = '42501';
end $$;
drop trigger if exists whatsmedi_provider_category_policy_append_only
  on public.whatsmedi_provider_category_service_policies;
create trigger whatsmedi_provider_category_policy_append_only
before update or delete on public.whatsmedi_provider_category_service_policies
for each row execute function public.whatsmedi_provider_category_policy_append_only();

-- Existing governed workflow service IDs are static policy identifiers. The
-- specialty rows are an explicit closed allow-list, rather than free text.
insert into public.whatsmedi_provider_category_service_policies(
  provider_type, canonical_service_id, specialty_code, policy_version,
  allowed_actions, consent_purpose
) values
  ('IMAGING_CENTRE', 'imaging_booking', null, 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('PHYSIOTHERAPIST', 'rehabilitation_session', null, 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('PHYSIOTHERAPIST', 'rehabilitation_follow_up', null, 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('NURSING_PROVIDER', 'authorised_nursing_service', null, 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('OPTICAL_PRACTICE', 'optical_exam_coordination', null, 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('OPTICAL_PRACTICE', 'eyewear_service_coordination', null, 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('OPTOMETRIST', 'optometry_consultation', 'optometry', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('MENTAL_HEALTH_PROFESSIONAL', 'confidential_consultation', 'psychiatry', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('MENTAL_HEALTH_PROFESSIONAL', 'confidential_follow_up', 'psychiatry', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_consultation', 'cardiology', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_consultation', 'dermatology', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_consultation', 'endocrinology', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_consultation', 'orthopaedics', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_consultation', 'ent', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_consultation', 'ophthalmology', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_consultation', 'gastroenterology', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_consultation', 'neurology', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_consultation', 'psychiatry', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_consultation', 'optometry', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_follow_up', 'cardiology', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_follow_up', 'dermatology', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_follow_up', 'endocrinology', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_follow_up', 'orthopaedics', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_follow_up', 'ent', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_follow_up', 'ophthalmology', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_follow_up', 'gastroenterology', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_follow_up', 'neurology', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_follow_up', 'psychiatry', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking'),
  ('SPECIALTY_CARE', 'specialty_follow_up', 'optometry', 1,
   array['ACCEPT','REJECT','REQUEST_CLARIFICATION','UPDATE_STATUS','COMPLETE'], 'appointment_booking')
on conflict do nothing;

create table if not exists public.whatsmedi_provider_service_bindings (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  provider_id uuid not null,
  service_id uuid not null,
  policy_id uuid not null references public.whatsmedi_provider_category_service_policies(id),
  policy_version integer not null check (policy_version > 0),
  status text not null default 'active' check (status in ('active','revoked')),
  bound_by uuid not null references auth.users(id),
  binding_reason text not null check (length(trim(binding_reason)) between 8 and 2048),
  bound_at timestamptz not null default now(),
  revoked_by uuid references auth.users(id),
  revoked_at timestamptz,
  revoked_reason text,
  foreign key (account_id, provider_id)
    references public.whatsmedi_providers(account_id, id),
  foreign key (account_id, service_id)
    references public.whatsmedi_services(account_id, id),
  check (
    (status = 'active' and revoked_by is null and revoked_at is null and revoked_reason is null)
    or
    (status = 'revoked' and revoked_by is not null and revoked_at is not null and revoked_reason is not null)
  )
);
create unique index if not exists whatsmedi_provider_service_binding_active
  on public.whatsmedi_provider_service_bindings(account_id, provider_id, service_id)
  where status = 'active';
create index if not exists whatsmedi_provider_service_binding_policy
  on public.whatsmedi_provider_service_bindings(policy_id, policy_version, status);

alter table public.whatsmedi_provider_category_service_policies enable row level security;
alter table public.whatsmedi_provider_service_bindings enable row level security;
revoke all on table public.whatsmedi_provider_category_service_policies
  from public, anon, authenticated;
revoke all on table public.whatsmedi_provider_service_bindings
  from public, anon, authenticated;
grant all on table public.whatsmedi_provider_category_service_policies to service_role;
grant all on table public.whatsmedi_provider_service_bindings to service_role;

create or replace function public.whatsmedi_bind_provider_service_policy(
  p_account uuid,
  p_actor uuid,
  p_provider uuid,
  p_service uuid,
  p_canonical_service_id text,
  p_specialty_code text,
  p_key text,
  p_reason text
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  provider_owner uuid;
  profile_provider_type text;
  profile_lifecycle_state text;
  profile_verification_status text;
  policy public.whatsmedi_provider_category_service_policies;
  prior public.whatsmedi_operational_commands;
  previous public.whatsmedi_provider_service_bindings;
  binding_id uuid;
  result jsonb;
  payload jsonb;
  specialty text := nullif(trim(coalesce(p_specialty_code, '')), '');
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode = '42501';
  end if;
  if nullif(trim(p_key), '') is null then
    raise exception 'Command key required' using errcode = '22023';
  end if;
  if nullif(trim(p_reason), '') is null or length(trim(p_reason)) > 2048 then
    raise exception 'Independent binding reason required' using errcode = '22023';
  end if;
  if nullif(trim(p_canonical_service_id), '') is null
     or trim(p_canonical_service_id) !~ '^[a-z][a-z0-9_]{2,79}$' then
    raise exception 'Canonical service policy required' using errcode = '22023';
  end if;
  perform public.whatsmedi_require_operator(p_account, p_actor, false);
  if not exists (
    select 1 from public.profiles
     where account_id = p_account and user_id = p_actor
       and account_role::text in ('owner','admin')
  ) then
    raise exception 'Qualified independent reviewer required' using errcode = '42501';
  end if;
  select providers.user_id, activation.provider_type,
         activation.lifecycle_state, activation.verification_status
    into provider_owner, profile_provider_type, profile_lifecycle_state,
         profile_verification_status
    from public.whatsmedi_providers providers
    join public.whatsmedi_provider_activation_profiles activation
      on activation.account_id = providers.account_id
     and activation.provider_id = providers.id
   where providers.account_id = p_account and providers.id = p_provider
   for update of providers, activation;
  if provider_owner is null then
    raise exception 'Verified provider activation required' using errcode = '42501';
  end if;
  if provider_owner = p_actor then
    raise exception 'Provider self-binding denied' using errcode = '42501';
  end if;
  if profile_verification_status is distinct from 'verified'
     or profile_lifecycle_state = 'paused' then
    raise exception 'Verified active provider required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.whatsmedi_services
     where id = p_service and account_id = p_account and provider_id = p_provider and active
  ) then
    raise exception 'Active provider service required' using errcode = '42501';
  end if;
  select * into policy
    from public.whatsmedi_provider_category_service_policies
   where provider_type = profile_provider_type
     and canonical_service_id = trim(p_canonical_service_id)
     and specialty_code is not distinct from specialty
     and active
   order by policy_version desc
   limit 1;
  if policy.id is null then
    raise exception 'Configured category service policy required' using errcode = '42501';
  end if;
  payload := jsonb_build_object(
    'providerId', p_provider,
    'serviceId', p_service,
    'policyId', policy.id,
    'policyVersion', policy.policy_version,
    'reason', trim(p_reason)
  );
  perform pg_advisory_xact_lock(hashtextextended(p_account::text || p_key, 0));
  select * into prior from public.whatsmedi_operational_commands
   where account_id = p_account and command_key = p_key;
  if prior.command_key is not null then
    if prior.actor_id <> p_actor
       or prior.operation <> 'provider.service_policy_bind'
       or prior.payload <> payload then
      raise exception 'Command conflict' using errcode = '23505';
    end if;
    return prior.result;
  end if;
  select * into previous from public.whatsmedi_provider_service_bindings
   where account_id = p_account and provider_id = p_provider
     and service_id = p_service and status = 'active'
   for update;
  if previous.id is not null
     and previous.policy_id = policy.id
     and previous.policy_version = policy.policy_version then
    binding_id := previous.id;
  else
    if previous.id is not null then
      update public.whatsmedi_provider_service_bindings
         set status = 'revoked', revoked_by = p_actor, revoked_at = now(),
             revoked_reason = 'Superseded by independently reviewed category binding'
       where id = previous.id;
    end if;
    insert into public.whatsmedi_provider_service_bindings(
      account_id, provider_id, service_id, policy_id, policy_version,
      bound_by, binding_reason
    ) values (
      p_account, p_provider, p_service, policy.id, policy.policy_version,
      p_actor, trim(p_reason)
    ) returning id into binding_id;
  end if;
  result := jsonb_build_object(
    'bindingId', binding_id,
    'providerId', p_provider,
    'serviceId', p_service,
    'providerType', profile_provider_type,
    'canonicalServiceId', policy.canonical_service_id,
    'specialtyCode', policy.specialty_code,
    'policyVersion', policy.policy_version,
    'status', 'active'
  );
  insert into public.whatsmedi_operational_commands(
    account_id, command_key, actor_id, operation, payload, result
  ) values (
    p_account, p_key, p_actor, 'provider.service_policy_bind', payload, result
  );
  insert into public.whatsmedi_ai_audit(account_id, correlation_id, action, metadata)
  values (
    p_account, gen_random_uuid()::text, 'provider.service_policy.bound',
    jsonb_build_object(
      'actorId', p_actor, 'bindingId', binding_id, 'providerId', p_provider,
      'serviceId', p_service, 'policyId', policy.id,
      'policyVersion', policy.policy_version
    )
  );
  return result;
end $$;

create or replace function public.whatsmedi_provider_category_request_action(
  p_account uuid,
  p_actor uuid,
  p_request uuid,
  p_key text,
  p_version integer,
  p_action text,
  p_evidence text,
  p_payload jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  request_row public.whatsmedi_provider_requests;
  request_service_id uuid;
  profile public.whatsmedi_provider_activation_profiles;
  binding public.whatsmedi_provider_service_bindings;
  policy public.whatsmedi_provider_category_service_policies;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode = '42501';
  end if;
  select * into request_row
    from public.whatsmedi_provider_requests where id = p_request;
  -- Check tenant first: neither profile nor binding may become an oracle for a
  -- foreign request identifier.
  if request_row.id is null
     or request_row.provider_account_id is distinct from p_account then
    raise exception 'Request outside account' using errcode = '42501';
  end if;
  select slots.service_id into request_service_id
    from public.whatsmedi_supply_slots slots
   where slots.id = request_row.slot_id and slots.account_id = p_account;
  if request_service_id is null then
    raise exception 'Request service unavailable' using errcode = '42501';
  end if;
  select * into profile
    from public.whatsmedi_provider_activation_profiles
   where account_id = p_account and provider_id = request_row.provider_id;
  if profile.account_id is null
     or profile.verification_status is distinct from 'verified'
     or profile.lifecycle_state = 'paused' then
    raise exception 'Verified active provider required' using errcode = '42501';
  end if;
  select * into binding
    from public.whatsmedi_provider_service_bindings
   where account_id = p_account
     and provider_id = request_row.provider_id
     and service_id = request_service_id
     and status = 'active';
  if binding.id is null then
    raise exception 'Active category service binding required' using errcode = '42501';
  end if;
  select * into policy
    from public.whatsmedi_provider_category_service_policies
   where id = binding.policy_id
     and policy_version = binding.policy_version
     and active;
  if policy.id is null then
    raise exception 'Active category service policy required' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.whatsmedi_provider_category_service_policies newer
     where newer.provider_type = policy.provider_type
       and newer.canonical_service_id = policy.canonical_service_id
       and newer.specialty_code is not distinct from policy.specialty_code
       and newer.active
       and newer.policy_version > policy.policy_version
  ) then
    raise exception 'Stale provider category policy binding' using errcode = '42501';
  end if;
  if policy.provider_type is distinct from profile.provider_type then
    raise exception 'Provider category binding mismatch' using errcode = '42501';
  end if;
  if p_action is null or not (p_action = any(policy.allowed_actions)) then
    raise exception 'Provider category action unavailable' using errcode = '42501';
  end if;
  if policy.consent_purpose <> 'appointment_booking' then
    raise exception 'Provider category consent policy unavailable' using errcode = '42501';
  end if;
  perform public.whatsmedi_supply_consent(request_row.account_id, request_row.person_id);
  return public.whatsmedi_provider_request_action(
    p_account, p_actor, p_request, p_key, p_version, p_action, p_evidence, p_payload
  );
end $$;

revoke all on function public.whatsmedi_provider_category_policy_append_only()
  from public, anon, authenticated, service_role;
revoke all on function public.whatsmedi_bind_provider_service_policy(uuid,uuid,uuid,uuid,text,text,text,text)
  from public, anon, authenticated;
revoke all on function public.whatsmedi_provider_category_request_action(uuid,uuid,uuid,text,integer,text,text,jsonb)
  from public, anon, authenticated;
grant execute on function public.whatsmedi_bind_provider_service_policy(uuid,uuid,uuid,uuid,text,text,text,text)
  to service_role;
grant execute on function public.whatsmedi_provider_category_request_action(uuid,uuid,uuid,text,integer,text,text,jsonb)
  to service_role;

commit;
