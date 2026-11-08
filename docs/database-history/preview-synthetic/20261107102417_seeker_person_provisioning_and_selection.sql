-- Forward-only local release candidate: durable authenticated user -> person
-- provisioning and opaque authorised subject selection.
--
-- This extends the existing purpose-scoped person authorization contract. It
-- does not create a client identity API: all tables and RPCs remain
-- service-role-only, and callers receive only server-minted opaque handles.
begin;

create table public.whatsmedi_seeker_person_bindings (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  user_id uuid not null references auth.users(id),
  person_id uuid not null,
  relationship text not null check(relationship in ('self','dependant','caregiver')),
  provenance text not null check(provenance in ('authenticated_seeker_binding','caregiver_grant')),
  -- The version identifies the durable relationship record, not an inferred
  -- browser choice. A handle is invalid as soon as this version is no longer
  -- current or its underlying purpose grant is no longer active.
  version integer not null default 1 check(version > 0),
  consent_version text,
  status text not null default 'active' check(status in ('active','revoked','inactive')),
  revoked_at timestamptz,
  revoked_reason text,
  created_at timestamptz not null default now(),
  created_by uuid not null references auth.users(id),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict,
  check(
    (status='active' and revoked_at is null and revoked_reason is null)
    or (status in ('revoked','inactive') and revoked_at is not null)
  ),
  check(
    (relationship='caregiver' and provenance='caregiver_grant')
    or (relationship in ('self','dependant') and provenance='authenticated_seeker_binding')
  ),
  check(relationship <> 'self' or consent_version is not null)
);

-- One authenticated user has one canonical active self person inside an
-- account. Dependants and caregiver targets retain their own durable rows.
create unique index whatsmedi_seeker_person_binding_one_self
  on public.whatsmedi_seeker_person_bindings(account_id,user_id)
  where relationship='self' and status='active';
create unique index whatsmedi_seeker_person_binding_current_target
  on public.whatsmedi_seeker_person_bindings(account_id,user_id,person_id,relationship)
  where status='active';
create index whatsmedi_seeker_person_binding_lookup
  on public.whatsmedi_seeker_person_bindings(account_id,user_id,status,relationship);

create table public.whatsmedi_seeker_person_provision_commands (
  account_id uuid not null references public.accounts(id),
  user_id uuid not null references auth.users(id),
  command_key text not null check(length(command_key) between 8 and 200),
  purpose text not null check(purpose in (
    'clinical_conversation','health_assessment','medication_action',
    'appointment_booking','diagnostic_action','care_coordination','follow_up'
  )),
  consent_version text not null check(length(trim(consent_version)) between 1 and 160),
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key(account_id,user_id,command_key)
);

create table public.whatsmedi_seeker_person_selection_handles (
  id uuid primary key default gen_random_uuid(),
  binding_id uuid not null references public.whatsmedi_seeker_person_bindings(id) on delete restrict,
  account_id uuid not null references public.accounts(id),
  user_id uuid not null references auth.users(id),
  person_id uuid not null,
  purpose text not null check(purpose in (
    'clinical_conversation','health_assessment','medication_action',
    'appointment_booking','diagnostic_action','care_coordination','follow_up'
  )),
  relationship text not null check(relationship in ('self','dependant','caregiver')),
  binding_version integer not null check(binding_version > 0),
  handle_hash text not null unique check(handle_hash ~ '^[a-f0-9]{64}$'),
  status text not null default 'active' check(status in ('active','revoked','expired')),
  expires_at timestamptz not null,
  invalidated_at timestamptz,
  invalidated_reason text,
  created_at timestamptz not null default now(),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict,
  check(expires_at > created_at),
  check(
    (status='active' and invalidated_at is null and invalidated_reason is null)
    or (status in ('revoked','expired') and invalidated_at is not null)
  )
);
create index whatsmedi_seeker_person_selection_lookup
  on public.whatsmedi_seeker_person_selection_handles(account_id,user_id,purpose,handle_hash,expires_at)
  where status='active';

create table public.whatsmedi_seeker_person_selection_commands (
  account_id uuid not null references public.accounts(id),
  user_id uuid not null references auth.users(id),
  command_key text not null check(length(command_key) between 8 and 200),
  person_id uuid not null,
  purpose text not null check(purpose in (
    'clinical_conversation','health_assessment','medication_action',
    'appointment_booking','diagnostic_action','care_coordination','follow_up'
  )),
  handle_hash text not null check(handle_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key(account_id,user_id,command_key),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict
);

create table public.whatsmedi_seeker_person_binding_audit (
  id bigint generated always as identity primary key,
  binding_id uuid references public.whatsmedi_seeker_person_bindings(id) on delete restrict,
  selection_id uuid references public.whatsmedi_seeker_person_selection_handles(id) on delete restrict,
  account_id uuid not null references public.accounts(id),
  user_id uuid not null references auth.users(id),
  person_id uuid,
  purpose text,
  event text not null check(event in (
    'provisioned','purpose_authorized','binding_materialized','handle_issued',
    'selected','expired','authorization_lost','revoked'
  )),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index whatsmedi_seeker_person_binding_audit_lookup
  on public.whatsmedi_seeker_person_binding_audit(account_id,user_id,created_at desc);

alter table public.whatsmedi_seeker_person_bindings enable row level security;
alter table public.whatsmedi_seeker_person_provision_commands enable row level security;
alter table public.whatsmedi_seeker_person_selection_handles enable row level security;
alter table public.whatsmedi_seeker_person_selection_commands enable row level security;
alter table public.whatsmedi_seeker_person_binding_audit enable row level security;
revoke all on public.whatsmedi_seeker_person_bindings,
  public.whatsmedi_seeker_person_provision_commands,
  public.whatsmedi_seeker_person_selection_handles,
  public.whatsmedi_seeker_person_selection_commands,
  public.whatsmedi_seeker_person_binding_audit
from public,anon,authenticated,service_role;

create function public.whatsmedi_seeker_person_binding_audit_guard()
returns trigger
language plpgsql
set search_path=pg_catalog,pg_temp
as $$
begin
  if tg_op <> 'INSERT' then
    raise exception 'Seeker person binding audit is append-only' using errcode='55000';
  end if;
  return new;
end $$;

create trigger whatsmedi_seeker_person_binding_audit_immutable
before update or delete on public.whatsmedi_seeker_person_binding_audit
for each row execute function public.whatsmedi_seeker_person_binding_audit_guard();

create function public.whatsmedi_seeker_person_required_scope(p_purpose text)
returns text
language sql
immutable
set search_path=pg_catalog
as $$
  select case p_purpose
    when 'clinical_conversation' then 'VIEW_HEALTH_RECORDS'
    when 'health_assessment' then 'VIEW_HEALTH_RECORDS'
    when 'medication_action' then 'MANAGE_REMINDERS'
    when 'appointment_booking' then 'MANAGE_APPOINTMENTS'
    when 'diagnostic_action' then 'VIEW_REPORTS'
    when 'care_coordination' then 'VIEW_HEALTH_RECORDS'
    when 'follow_up' then 'VIEW_REQUEST_STATUS'
    else null
  end
$$;

create function public.whatsmedi_seeker_person_provision_self(
  p_account uuid,
  p_actor uuid,
  p_key text,
  p_purpose text,
  p_consent_version text
)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,public
as $$
declare
  v_prior public.whatsmedi_seeker_person_provision_commands%rowtype;
  v_binding public.whatsmedi_seeker_person_bindings%rowtype;
  v_person uuid;
  v_result jsonb;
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
    or p_consent_version is null or length(trim(p_consent_version)) not between 1 and 160 then
    raise exception 'Invalid seeker person provisioning command' using errcode='22023';
  end if;
  if not exists(select 1 from public.profiles where account_id=p_account and user_id=p_actor) then
    raise exception 'Authenticated account membership required' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(
    'seeker-person-provision:'||p_account::text||':'||p_actor::text,0
  ));
  select * into v_prior from public.whatsmedi_seeker_person_provision_commands
  where account_id=p_account and user_id=p_actor and command_key=p_key;
  if found then
    if v_prior.purpose <> p_purpose or v_prior.consent_version <> trim(p_consent_version) then
      raise exception 'Seeker person provisioning idempotency key conflict' using errcode='23505';
    end if;
    return v_prior.result || jsonb_build_object('replayed',true);
  end if;

  select * into v_binding from public.whatsmedi_seeker_person_bindings
  where account_id=p_account and user_id=p_actor and relationship='self' and status='active'
  for update;
  if found then
    v_person:=v_binding.person_id;
  else
    insert into public.whatsmedi_persons default values returning id into v_person;
    insert into public.whatsmedi_person_accounts(account_id,person_id,status)
    values(p_account,v_person,'active');
    insert into public.whatsmedi_seeker_person_bindings(
      account_id,user_id,person_id,relationship,provenance,consent_version,created_by
    ) values(
      p_account,p_actor,v_person,'self','authenticated_seeker_binding',trim(p_consent_version),p_actor
    ) returning * into v_binding;
    insert into public.whatsmedi_seeker_person_binding_audit(
      binding_id,account_id,user_id,person_id,purpose,event,metadata
    ) values(
      v_binding.id,p_account,p_actor,v_person,p_purpose,'provisioned',
      jsonb_build_object('relationshipVersion',v_binding.version,'consentVersion',trim(p_consent_version))
    );
  end if;

  insert into public.whatsmedi_person_authorizations(
    account_id,person_id,actor_type,actor_id,purpose,relationship,status
  ) values(
    p_account,v_person,'patient',p_actor::text,p_purpose,'self','active'
  ) on conflict(account_id,person_id,actor_type,actor_id,purpose) do nothing;
  if not exists(
    select 1 from public.whatsmedi_person_authorizations
    where account_id=p_account and person_id=v_person and actor_type='patient'
      and actor_id=p_actor::text and purpose=p_purpose and relationship='self'
      and status='active' and (expires_at is null or expires_at>now())
  ) then
    raise exception 'Active purpose consent requires separate regrant' using errcode='42501';
  end if;

  v_result:=jsonb_build_object(
    'accountId',p_account,'actorUserId',p_actor,'personId',v_person,
    'relationship','self','permittedScopes',jsonb_build_array(),
    'consent',jsonb_build_object('purpose',p_purpose,'status','active','expiresAt',null),
    'provenance','authenticated_seeker_binding',
    'relationshipVersion',v_binding.version,'bindingVersion',v_binding.version,'replayed',false
  );
  insert into public.whatsmedi_seeker_person_provision_commands(
    account_id,user_id,command_key,purpose,consent_version,result
  ) values(p_account,p_actor,p_key,p_purpose,trim(p_consent_version),v_result);
  insert into public.whatsmedi_seeker_person_binding_audit(
    binding_id,account_id,user_id,person_id,purpose,event,metadata
  ) values(
    v_binding.id,p_account,p_actor,v_person,p_purpose,'purpose_authorized',
    jsonb_build_object('consentVersion',trim(p_consent_version),'relationshipVersion',v_binding.version)
  );
  return v_result;
end $$;

create function public.whatsmedi_seeker_person_selection_issue(
  p_account uuid,
  p_actor uuid,
  p_key text,
  p_person uuid,
  p_purpose text,
  p_handle_hash text,
  p_expires_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,public
as $$
declare
  v_prior public.whatsmedi_seeker_person_selection_commands%rowtype;
  v_binding public.whatsmedi_seeker_person_bindings%rowtype;
  v_selection public.whatsmedi_seeker_person_selection_handles%rowtype;
  v_relationship text;
  v_provenance text;
  v_consent_expires timestamptz;
  v_grant_expires timestamptz;
  v_required_scope text;
  v_result jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  if p_account is null or p_actor is null or p_person is null
    or p_key is null or length(p_key) not between 8 and 200
    or p_purpose not in (
      'clinical_conversation','health_assessment','medication_action',
      'appointment_booking','diagnostic_action','care_coordination','follow_up'
    ) or p_handle_hash is null or p_handle_hash !~ '^[a-f0-9]{64}$'
    or p_expires_at is null or p_expires_at<=now() or p_expires_at>now()+interval '8 hours' then
    raise exception 'Invalid seeker subject selection command' using errcode='22023';
  end if;
  if not exists(select 1 from public.profiles where account_id=p_account and user_id=p_actor) then
    raise exception 'Authenticated account membership required' using errcode='42501';
  end if;
  if not exists(select 1 from public.whatsmedi_person_accounts where account_id=p_account and person_id=p_person and status='active') then
    raise exception 'Person outside active account' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(
    'seeker-person-selection:'||p_account::text||':'||p_actor::text||':'||p_key,0
  ));
  select * into v_prior from public.whatsmedi_seeker_person_selection_commands
  where account_id=p_account and user_id=p_actor and command_key=p_key;
  if found then
    if v_prior.person_id<>p_person or v_prior.purpose<>p_purpose
      or v_prior.handle_hash<>p_handle_hash or v_prior.expires_at<>p_expires_at then
      raise exception 'Seeker subject selection idempotency key conflict' using errcode='23505';
    end if;
    return v_prior.result || jsonb_build_object('replayed',true);
  end if;

  select relationship,expires_at into v_relationship,v_consent_expires
  from public.whatsmedi_person_authorizations
  where account_id=p_account and person_id=p_person and actor_type='patient'
    and actor_id=p_actor::text and purpose=p_purpose and status='active'
    and (expires_at is null or expires_at>now())
    and relationship in ('self','dependant');
  if found then
    v_provenance:='authenticated_seeker_binding';
  else
    v_required_scope:=public.whatsmedi_seeker_person_required_scope(p_purpose);
    select a.expires_at,g.expires_at into v_consent_expires,v_grant_expires
    from public.whatsmedi_caregiver_grants g
    join public.whatsmedi_person_authorizations a
      on a.account_id=g.account_id and a.person_id=g.person_id
      and a.actor_type='caregiver' and a.actor_id=p_actor::text
      and a.purpose=p_purpose and a.status='active'
      and (a.expires_at is null or a.expires_at>now())
    where g.account_id=p_account and g.person_id=p_person and g.caregiver_user_id=p_actor
      and g.status='active' and (g.expires_at is null or g.expires_at>now())
      and v_required_scope=any(g.permissions)
    order by g.created_at desc limit 1;
    if not found then
      raise exception 'Active seeker person authority required' using errcode='42501';
    end if;
    v_relationship:='caregiver';
    v_provenance:='caregiver_grant';
  end if;

  select * into v_binding from public.whatsmedi_seeker_person_bindings
  where account_id=p_account and user_id=p_actor and person_id=p_person
    and relationship=v_relationship and status='active'
  for update;
  if not found then
    if v_relationship='self' and exists(
      select 1 from public.whatsmedi_seeker_person_bindings
      where account_id=p_account and user_id=p_actor and relationship='self' and status='active'
    ) then
      raise exception 'Canonical self binding mismatch' using errcode='42501';
    end if;
    insert into public.whatsmedi_seeker_person_bindings(
      account_id,user_id,person_id,relationship,provenance,consent_version,created_by
    ) values(
      p_account,p_actor,p_person,v_relationship,v_provenance,
      case when v_relationship='self' then 'legacy-authorized-person-record' else null end,p_actor
    ) returning * into v_binding;
    insert into public.whatsmedi_seeker_person_binding_audit(
      binding_id,account_id,user_id,person_id,purpose,event,metadata
    ) values(
      v_binding.id,p_account,p_actor,p_person,p_purpose,'binding_materialized',
      jsonb_build_object('relationshipVersion',v_binding.version,'provenance',v_provenance)
    );
  end if;
  insert into public.whatsmedi_seeker_person_selection_handles(
    binding_id,account_id,user_id,person_id,purpose,relationship,binding_version,handle_hash,expires_at
  ) values(
    v_binding.id,p_account,p_actor,p_person,p_purpose,v_relationship,v_binding.version,p_handle_hash,p_expires_at
  ) returning * into v_selection;
  v_result:=jsonb_build_object(
    'selectionId',v_selection.id,'expiresAt',v_selection.expires_at,
    'relationshipVersion',v_binding.version,'bindingVersion',v_binding.version,'replayed',false
  );
  insert into public.whatsmedi_seeker_person_selection_commands(
    account_id,user_id,command_key,person_id,purpose,handle_hash,expires_at,result
  ) values(p_account,p_actor,p_key,p_person,p_purpose,p_handle_hash,p_expires_at,v_result);
  insert into public.whatsmedi_seeker_person_binding_audit(
    binding_id,selection_id,account_id,user_id,person_id,purpose,event,metadata
  ) values(
    v_binding.id,v_selection.id,p_account,p_actor,p_person,p_purpose,'handle_issued',
    jsonb_build_object('relationshipVersion',v_binding.version)
  );
  return v_result;
end $$;

create function public.whatsmedi_seeker_person_selection_resolve(
  p_account uuid,
  p_actor uuid,
  p_purpose text,
  p_handle_hash text
)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,public
as $$
declare
  v_selection public.whatsmedi_seeker_person_selection_handles%rowtype;
  v_binding public.whatsmedi_seeker_person_bindings%rowtype;
  v_required_scope text;
  v_permissions text[]:=array[]::text[];
  v_consent_expires timestamptz;
  v_grant_expires timestamptz;
  v_expiry timestamptz;
  v_authorized boolean:=false;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  if p_account is null or p_actor is null
    or p_purpose not in (
      'clinical_conversation','health_assessment','medication_action',
      'appointment_booking','diagnostic_action','care_coordination','follow_up'
    ) or p_handle_hash is null or p_handle_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid seeker subject selection lookup' using errcode='22023';
  end if;
  select * into v_selection from public.whatsmedi_seeker_person_selection_handles
  where account_id=p_account and user_id=p_actor and purpose=p_purpose and handle_hash=p_handle_hash
  for update;
  if not found or v_selection.status<>'active' then return null; end if;
  if v_selection.expires_at<=now() then
    update public.whatsmedi_seeker_person_selection_handles
    set status='expired',invalidated_at=now(),invalidated_reason='selection_expired'
    where id=v_selection.id;
    insert into public.whatsmedi_seeker_person_binding_audit(
      binding_id,selection_id,account_id,user_id,person_id,purpose,event
    ) values(v_selection.binding_id,v_selection.id,p_account,p_actor,v_selection.person_id,p_purpose,'expired');
    return null;
  end if;
  if not exists(select 1 from public.profiles where account_id=p_account and user_id=p_actor)
    or not exists(select 1 from public.whatsmedi_person_accounts where account_id=p_account and person_id=v_selection.person_id and status='active') then
    update public.whatsmedi_seeker_person_selection_handles
    set status='revoked',invalidated_at=now(),invalidated_reason='account_or_person_membership_lost'
    where id=v_selection.id;
    insert into public.whatsmedi_seeker_person_binding_audit(
      binding_id,selection_id,account_id,user_id,person_id,purpose,event
    ) values(v_selection.binding_id,v_selection.id,p_account,p_actor,v_selection.person_id,p_purpose,'authorization_lost');
    return null;
  end if;
  select * into v_binding from public.whatsmedi_seeker_person_bindings
  where id=v_selection.binding_id and account_id=p_account and user_id=p_actor
    and person_id=v_selection.person_id and status='active'
  for update;
  if not found or v_binding.version<>v_selection.binding_version or v_binding.relationship<>v_selection.relationship then
    update public.whatsmedi_seeker_person_selection_handles
    set status='revoked',invalidated_at=now(),invalidated_reason='binding_version_lost'
    where id=v_selection.id;
    insert into public.whatsmedi_seeker_person_binding_audit(
      binding_id,selection_id,account_id,user_id,person_id,purpose,event
    ) values(v_selection.binding_id,v_selection.id,p_account,p_actor,v_selection.person_id,p_purpose,'authorization_lost');
    return null;
  end if;
  if v_selection.relationship in ('self','dependant') then
    select expires_at into v_consent_expires
    from public.whatsmedi_person_authorizations
    where account_id=p_account and person_id=v_selection.person_id and actor_type='patient'
      and actor_id=p_actor::text and purpose=p_purpose and relationship=v_selection.relationship
      and status='active' and (expires_at is null or expires_at>now());
    v_authorized:=found;
  else
    v_required_scope:=public.whatsmedi_seeker_person_required_scope(p_purpose);
    select g.permissions,a.expires_at,g.expires_at into v_permissions,v_consent_expires,v_grant_expires
    from public.whatsmedi_caregiver_grants g
    join public.whatsmedi_person_authorizations a
      on a.account_id=g.account_id and a.person_id=g.person_id
      and a.actor_type='caregiver' and a.actor_id=p_actor::text
      and a.purpose=p_purpose and a.status='active'
      and (a.expires_at is null or a.expires_at>now())
    where g.account_id=p_account and g.person_id=v_selection.person_id and g.caregiver_user_id=p_actor
      and g.status='active' and (g.expires_at is null or g.expires_at>now())
      and v_required_scope=any(g.permissions)
    order by g.created_at desc limit 1;
    v_authorized:=found;
  end if;
  if not v_authorized then
    update public.whatsmedi_seeker_person_selection_handles
    set status='revoked',invalidated_at=now(),invalidated_reason='purpose_authority_lost'
    where id=v_selection.id;
    insert into public.whatsmedi_seeker_person_binding_audit(
      binding_id,selection_id,account_id,user_id,person_id,purpose,event,metadata
    ) values(
      v_binding.id,v_selection.id,p_account,p_actor,v_selection.person_id,p_purpose,'authorization_lost',
      jsonb_build_object('reason','purpose_authority_lost')
    );
    return null;
  end if;
  v_expiry:=v_consent_expires;
  if v_grant_expires is not null and (v_expiry is null or v_grant_expires<v_expiry) then
    v_expiry:=v_grant_expires;
  end if;
  insert into public.whatsmedi_seeker_person_binding_audit(
    binding_id,selection_id,account_id,user_id,person_id,purpose,event,metadata
  ) values(
    v_binding.id,v_selection.id,p_account,p_actor,v_selection.person_id,p_purpose,'selected',
    jsonb_build_object('relationshipVersion',v_binding.version)
  );
  return jsonb_build_object(
    'accountId',p_account,'actorUserId',p_actor,'personId',v_selection.person_id,
    'relationship',v_selection.relationship,'relationshipVersion',v_binding.version,
    'permittedScopes',to_jsonb(v_permissions),
    'consent',jsonb_build_object('purpose',p_purpose,'status','active','expiresAt',v_expiry),
    'provenance',case when v_selection.relationship='caregiver' then 'caregiver_grant' else 'authenticated_seeker_binding' end
  );
end $$;

revoke all on function public.whatsmedi_seeker_person_binding_audit_guard(),
  public.whatsmedi_seeker_person_required_scope(text),
  public.whatsmedi_seeker_person_provision_self(uuid,uuid,text,text,text),
  public.whatsmedi_seeker_person_selection_issue(uuid,uuid,text,uuid,text,text,timestamptz),
  public.whatsmedi_seeker_person_selection_resolve(uuid,uuid,text,text)
from public,anon,authenticated;
grant execute on function public.whatsmedi_seeker_person_provision_self(uuid,uuid,text,text,text),
  public.whatsmedi_seeker_person_selection_issue(uuid,uuid,text,uuid,text,text,timestamptz),
  public.whatsmedi_seeker_person_selection_resolve(uuid,uuid,text,text)
to service_role;

notify pgrst,'reload schema';
commit;


