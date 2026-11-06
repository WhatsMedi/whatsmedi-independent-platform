-- Forward-only, server-only authenticated seeker -> person session binding.
--
-- A browser holds only an opaque handle in a Secure/HttpOnly cookie.  It
-- never supplies an account, actor, role, family or person while resolving a
-- session.  Every resolve rechecks the durable authorization/grant records,
-- so a consent expiry or revocation invalidates a previously issued session.
begin;

create table public.whatsmedi_seeker_person_sessions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  user_id uuid not null references auth.users(id),
  person_id uuid not null,
  purpose text not null check(purpose in (
    'clinical_conversation','health_assessment','medication_action',
    'appointment_booking','diagnostic_action','care_coordination','follow_up'
  )),
  relationship text not null check(relationship in ('self','dependant','caregiver')),
  -- This is a server-owned relationship epoch. Legacy direct sessions begin
  -- at one; opaque subject selections bind to the stricter relationship
  -- version contract in the later provisioning migration.
  relationship_version integer not null default 1 check(relationship_version > 0),
  session_hash text not null unique check(session_hash ~ '^[a-f0-9]{64}$'),
  status text not null default 'active' check(status in ('active','revoked','expired','superseded')),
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
    or (status in ('revoked','expired','superseded') and invalidated_at is not null)
  )
);

-- Exactly one current selection exists per authenticated actor/purpose. A
-- newly authorized selection supersedes the previous one inside the issue RPC.
create unique index whatsmedi_seeker_person_session_current_unique
  on public.whatsmedi_seeker_person_sessions(account_id,user_id,purpose)
  where status='active';
create index whatsmedi_seeker_person_session_lookup_idx
  on public.whatsmedi_seeker_person_sessions(account_id,user_id,purpose,session_hash,expires_at)
  where status='active';

create table public.whatsmedi_seeker_person_session_commands (
  account_id uuid not null references public.accounts(id),
  user_id uuid not null references auth.users(id),
  command_key text not null check(length(command_key) between 8 and 200),
  person_id uuid not null,
  purpose text not null check(purpose in (
    'clinical_conversation','health_assessment','medication_action',
    'appointment_booking','diagnostic_action','care_coordination','follow_up'
  )),
  session_hash text not null check(session_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key(account_id,user_id,command_key),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict
);

create table public.whatsmedi_seeker_person_session_audit (
  id bigint generated always as identity primary key,
  session_id uuid references public.whatsmedi_seeker_person_sessions(id) on delete restrict,
  account_id uuid not null references public.accounts(id),
  user_id uuid not null references auth.users(id),
  person_id uuid,
  purpose text,
  event text not null check(event in ('issued','resolved','revoked','expired','superseded','authorization_lost')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index whatsmedi_seeker_person_session_audit_lookup_idx
  on public.whatsmedi_seeker_person_session_audit(account_id,user_id,created_at desc);

alter table public.whatsmedi_seeker_person_sessions enable row level security;
alter table public.whatsmedi_seeker_person_session_commands enable row level security;
alter table public.whatsmedi_seeker_person_session_audit enable row level security;
revoke all on public.whatsmedi_seeker_person_sessions,
  public.whatsmedi_seeker_person_session_commands,
  public.whatsmedi_seeker_person_session_audit
from public,anon,authenticated,service_role;

create function public.whatsmedi_seeker_person_session_audit_guard()
returns trigger
language plpgsql
set search_path=pg_catalog,pg_temp
as $$
begin
  if tg_op <> 'INSERT' then
    raise exception 'Seeker person session audit is append-only' using errcode='55000';
  end if;
  return new;
end $$;

create trigger whatsmedi_seeker_person_session_audit_immutable
before update or delete on public.whatsmedi_seeker_person_session_audit
for each row execute function public.whatsmedi_seeker_person_session_audit_guard();

create function public.whatsmedi_seeker_person_session_issue(
  p_account uuid,
  p_actor uuid,
  p_key text,
  p_person uuid,
  p_purpose text,
  p_session_hash text,
  p_expires_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,public
as $$
declare
  v_prior public.whatsmedi_seeker_person_session_commands%rowtype;
  v_session public.whatsmedi_seeker_person_sessions%rowtype;
  v_relationship text;
  v_result jsonb;
  v_required_scope text;
  v_caregiver_expires timestamptz;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  if p_account is null or p_actor is null or p_person is null
    or p_key is null or length(p_key) not between 8 and 200
    or p_purpose not in (
      'clinical_conversation','health_assessment','medication_action',
      'appointment_booking','diagnostic_action','care_coordination','follow_up'
    )
    or p_session_hash is null or p_session_hash !~ '^[a-f0-9]{64}$'
    or p_expires_at is null or p_expires_at <= now()
    or p_expires_at > now() + interval '8 hours' then
    raise exception 'Invalid seeker session command' using errcode='22023';
  end if;
  if not exists(select 1 from public.profiles where account_id=p_account and user_id=p_actor) then
    raise exception 'Authenticated account membership required' using errcode='42501';
  end if;
  if not exists(select 1 from public.whatsmedi_person_accounts where account_id=p_account and person_id=p_person and status='active') then
    raise exception 'Person outside active account' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('seeker-session:'||p_account::text||':'||p_actor::text||':'||p_key,0));
  select * into v_prior from public.whatsmedi_seeker_person_session_commands
  where account_id=p_account and user_id=p_actor and command_key=p_key;
  if found then
    if v_prior.person_id <> p_person or v_prior.purpose <> p_purpose
      or v_prior.session_hash <> p_session_hash or v_prior.expires_at <> p_expires_at then
      raise exception 'Seeker session idempotency key conflict' using errcode='23505';
    end if;
    return v_prior.result || jsonb_build_object('replayed',true);
  end if;

  select relationship into v_relationship
  from public.whatsmedi_person_authorizations
  where account_id=p_account and person_id=p_person and actor_type='patient'
    and actor_id=p_actor::text and purpose=p_purpose and status='active'
    and (expires_at is null or expires_at>now())
    and relationship in ('self','dependant');

  if v_relationship is null then
    v_required_scope:=case p_purpose
      when 'clinical_conversation' then 'VIEW_HEALTH_RECORDS'
      when 'health_assessment' then 'VIEW_HEALTH_RECORDS'
      when 'medication_action' then 'MANAGE_REMINDERS'
      when 'appointment_booking' then 'MANAGE_APPOINTMENTS'
      when 'diagnostic_action' then 'VIEW_REPORTS'
      when 'care_coordination' then 'VIEW_HEALTH_RECORDS'
      when 'follow_up' then 'VIEW_REQUEST_STATUS'
    end;
    select g.expires_at into v_caregiver_expires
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
  end if;

  update public.whatsmedi_seeker_person_sessions
  set status='superseded',invalidated_at=now(),invalidated_reason='superseded_by_authorized_selection'
  where account_id=p_account and user_id=p_actor and purpose=p_purpose and status='active';
  insert into public.whatsmedi_seeker_person_session_audit(session_id,account_id,user_id,person_id,purpose,event,metadata)
  select id,account_id,user_id,person_id,purpose,'superseded',jsonb_build_object('reason','superseded_by_authorized_selection')
  from public.whatsmedi_seeker_person_sessions
  where account_id=p_account and user_id=p_actor and purpose=p_purpose
    and status='superseded' and invalidated_reason='superseded_by_authorized_selection'
    and invalidated_at >= now()-interval '1 second';
  insert into public.whatsmedi_seeker_person_sessions(account_id,user_id,person_id,purpose,relationship,session_hash,expires_at)
  values(p_account,p_actor,p_person,p_purpose,v_relationship,p_session_hash,p_expires_at)
  returning * into v_session;
  v_result:=jsonb_build_object(
    'sessionId',v_session.id,'expiresAt',v_session.expires_at,
    'relationshipVersion',v_session.relationship_version,'replayed',false
  );
  insert into public.whatsmedi_seeker_person_session_commands(account_id,user_id,command_key,person_id,purpose,session_hash,expires_at,result)
  values(p_account,p_actor,p_key,p_person,p_purpose,p_session_hash,p_expires_at,v_result);
  insert into public.whatsmedi_seeker_person_session_audit(session_id,account_id,user_id,person_id,purpose,event,metadata)
  values(
    v_session.id,p_account,p_actor,p_person,p_purpose,'issued',
    jsonb_build_object('relationship',v_relationship,'relationshipVersion',v_session.relationship_version)
  );
  return v_result;
end $$;

create function public.whatsmedi_seeker_person_session_resolve(
  p_account uuid,
  p_actor uuid,
  p_purpose text,
  p_session_hash text
)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,public
as $$
declare
  v_session public.whatsmedi_seeker_person_sessions%rowtype;
  v_relationship text;
  v_required_scope text;
  v_permissions text[] := array[]::text[];
  v_consent_expires timestamptz;
  v_grant_expires timestamptz;
  v_expiry timestamptz;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  if p_account is null or p_actor is null or p_purpose not in (
      'clinical_conversation','health_assessment','medication_action',
      'appointment_booking','diagnostic_action','care_coordination','follow_up'
    ) or p_session_hash is null or p_session_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid seeker session lookup' using errcode='22023';
  end if;
  select * into v_session from public.whatsmedi_seeker_person_sessions
  where account_id=p_account and user_id=p_actor and purpose=p_purpose and session_hash=p_session_hash
  for update;
  if not found or v_session.status <> 'active' then return null; end if;
  if v_session.expires_at <= now() then
    update public.whatsmedi_seeker_person_sessions set status='expired',invalidated_at=now(),invalidated_reason='session_expired' where id=v_session.id;
    insert into public.whatsmedi_seeker_person_session_audit(session_id,account_id,user_id,person_id,purpose,event,metadata)
    values(v_session.id,p_account,p_actor,v_session.person_id,p_purpose,'expired','{}');
    return null;
  end if;
  if not exists(select 1 from public.profiles where account_id=p_account and user_id=p_actor)
    or not exists(select 1 from public.whatsmedi_person_accounts where account_id=p_account and person_id=v_session.person_id and status='active') then
    update public.whatsmedi_seeker_person_sessions set status='revoked',invalidated_at=now(),invalidated_reason='account_or_person_membership_lost' where id=v_session.id;
    insert into public.whatsmedi_seeker_person_session_audit(session_id,account_id,user_id,person_id,purpose,event,metadata)
    values(v_session.id,p_account,p_actor,v_session.person_id,p_purpose,'authorization_lost','{}');
    return null;
  end if;
  select relationship,expires_at into v_relationship,v_consent_expires
  from public.whatsmedi_person_authorizations
  where account_id=p_account and person_id=v_session.person_id and actor_type='patient'
    and actor_id=p_actor::text and purpose=p_purpose and status='active'
    and (expires_at is null or expires_at>now()) and relationship in ('self','dependant');
  if found then
    v_permissions:=array[]::text[];
  else
    v_required_scope:=case p_purpose
      when 'clinical_conversation' then 'VIEW_HEALTH_RECORDS'
      when 'health_assessment' then 'VIEW_HEALTH_RECORDS'
      when 'medication_action' then 'MANAGE_REMINDERS'
      when 'appointment_booking' then 'MANAGE_APPOINTMENTS'
      when 'diagnostic_action' then 'VIEW_REPORTS'
      when 'care_coordination' then 'VIEW_HEALTH_RECORDS'
      when 'follow_up' then 'VIEW_REQUEST_STATUS'
    end;
    select g.permissions,g.expires_at,a.expires_at into v_permissions,v_grant_expires,v_consent_expires
    from public.whatsmedi_caregiver_grants g
    join public.whatsmedi_person_authorizations a
      on a.account_id=g.account_id and a.person_id=g.person_id
      and a.actor_type='caregiver' and a.actor_id=p_actor::text
      and a.purpose=p_purpose and a.status='active' and (a.expires_at is null or a.expires_at>now())
    where g.account_id=p_account and g.person_id=v_session.person_id and g.caregiver_user_id=p_actor
      and g.status='active' and (g.expires_at is null or g.expires_at>now())
      and v_required_scope=any(g.permissions)
    order by g.created_at desc limit 1;
    if not found then
      update public.whatsmedi_seeker_person_sessions set status='revoked',invalidated_at=now(),invalidated_reason='purpose_authority_lost' where id=v_session.id;
      insert into public.whatsmedi_seeker_person_session_audit(session_id,account_id,user_id,person_id,purpose,event,metadata)
      values(v_session.id,p_account,p_actor,v_session.person_id,p_purpose,'authorization_lost',jsonb_build_object('reason','purpose_authority_lost'));
      return null;
    end if;
    v_relationship:='caregiver';
  end if;
  v_expiry:=v_consent_expires;
  if v_grant_expires is not null and (v_expiry is null or v_grant_expires < v_expiry) then v_expiry:=v_grant_expires; end if;
  insert into public.whatsmedi_seeker_person_session_audit(session_id,account_id,user_id,person_id,purpose,event,metadata)
  values(
    v_session.id,p_account,p_actor,v_session.person_id,p_purpose,'resolved',
    jsonb_build_object('relationship',v_relationship,'relationshipVersion',v_session.relationship_version)
  );
  return jsonb_build_object(
    'accountId',p_account,'actorUserId',p_actor,'personId',v_session.person_id,
    'relationship',v_relationship,'relationshipVersion',v_session.relationship_version,
    'permittedScopes',to_jsonb(v_permissions),
    'consent',jsonb_build_object('purpose',p_purpose,'status','active','expiresAt',v_expiry),
    'provenance',case when v_relationship='caregiver' then 'caregiver_grant' else 'authenticated_seeker_binding' end
  );
end $$;

create function public.whatsmedi_seeker_person_session_revoke(
  p_account uuid,
  p_actor uuid,
  p_session_hash text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path=pg_catalog,public
as $$
declare v_session public.whatsmedi_seeker_person_sessions%rowtype;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
  if p_account is null or p_actor is null or p_session_hash is null or p_session_hash !~ '^[a-f0-9]{64}$'
    or p_reason is null or length(trim(p_reason)) not between 1 and 200 then
    raise exception 'Invalid seeker session revocation' using errcode='22023';
  end if;
  select * into v_session from public.whatsmedi_seeker_person_sessions
  where account_id=p_account and user_id=p_actor and session_hash=p_session_hash for update;
  if not found then raise exception 'Seeker session access denied' using errcode='42501'; end if;
  if v_session.status <> 'active' then return; end if;
  update public.whatsmedi_seeker_person_sessions
  set status='revoked',invalidated_at=now(),invalidated_reason=trim(p_reason)
  where id=v_session.id;
  insert into public.whatsmedi_seeker_person_session_audit(session_id,account_id,user_id,person_id,purpose,event,metadata)
  values(v_session.id,p_account,p_actor,v_session.person_id,v_session.purpose,'revoked',jsonb_build_object('reason',trim(p_reason)));
end $$;

revoke all on function public.whatsmedi_seeker_person_session_audit_guard(),
  public.whatsmedi_seeker_person_session_issue(uuid,uuid,text,uuid,text,text,timestamptz),
  public.whatsmedi_seeker_person_session_resolve(uuid,uuid,text,text),
  public.whatsmedi_seeker_person_session_revoke(uuid,uuid,text,text)
from public,anon,authenticated;
grant execute on function public.whatsmedi_seeker_person_session_issue(uuid,uuid,text,uuid,text,text,timestamptz),
  public.whatsmedi_seeker_person_session_resolve(uuid,uuid,text,text),
  public.whatsmedi_seeker_person_session_revoke(uuid,uuid,text,text)
to service_role;

notify pgrst,'reload schema';
commit;
