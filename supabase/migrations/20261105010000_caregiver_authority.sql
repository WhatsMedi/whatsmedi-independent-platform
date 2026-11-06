-- Forward-only, server-only caregiver authority lifecycle.
--
-- This contract deliberately creates no public invitation endpoint or
-- transport message. A future authenticated channel must derive the actor
-- before it calls these service-role RPCs.
begin;

create table public.whatsmedi_caregiver_grants (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  caregiver_user_id uuid not null references auth.users(id),
  grantor_user_id uuid not null references auth.users(id),
  permissions text[] not null check(
    cardinality(permissions) between 1 and 5
    and permissions <@ array[
      'VIEW_HEALTH_RECORDS',
      'VIEW_REPORTS',
      'VIEW_REQUEST_STATUS',
      'MANAGE_APPOINTMENTS',
      'MANAGE_REMINDERS'
    ]::text[]
  ),
  status text not null default 'pending' check(status in ('pending','active','revoked','expired','declined')),
  expires_at timestamptz,
  accepted_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id),
  revoked_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict,
  check(caregiver_user_id <> grantor_user_id),
  check(expires_at is null or expires_at > created_at),
  check(
    (status='pending' and accepted_at is null and revoked_at is null and revoked_by is null)
    or (status='active' and accepted_at is not null and revoked_at is null and revoked_by is null)
    or (status='revoked' and revoked_at is not null and revoked_by is not null)
    or (status in ('expired','declined') and revoked_at is null and revoked_by is null)
  )
);

create unique index whatsmedi_caregiver_grant_open_unique
  on public.whatsmedi_caregiver_grants(account_id,person_id,caregiver_user_id)
  where status in ('pending','active');
create index whatsmedi_caregiver_grant_scope_lookup
  on public.whatsmedi_caregiver_grants(account_id,person_id,caregiver_user_id,status,expires_at);

-- The generic operational command ledger can retain arbitrary payloads.
-- Caregiver lifecycle commands retain only a payload digest and result.
create table public.whatsmedi_caregiver_commands (
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  command_key text not null check(length(command_key) between 8 and 200),
  actor_id uuid not null references auth.users(id),
  operation text not null check(operation in ('caregiver.invite','caregiver.accept','caregiver.revoke')),
  payload_sha256 text not null check(payload_sha256 ~ '^[a-f0-9]{64}$'),
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key(account_id,person_id,command_key),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict
);

alter table public.whatsmedi_caregiver_grants enable row level security;
alter table public.whatsmedi_caregiver_commands enable row level security;
revoke all on public.whatsmedi_caregiver_grants,
  public.whatsmedi_caregiver_commands
from public,anon,authenticated,service_role;

create function public.whatsmedi_caregiver_grant_updated_at()
returns trigger
language plpgsql
set search_path=pg_catalog,pg_temp
as $$
begin
  if old.account_id is distinct from new.account_id
    or old.person_id is distinct from new.person_id
    or old.caregiver_user_id is distinct from new.caregiver_user_id
    or old.grantor_user_id is distinct from new.grantor_user_id
    or old.permissions is distinct from new.permissions
    or old.created_at is distinct from new.created_at then
    raise exception 'Caregiver grant authority is immutable' using errcode='55000';
  end if;
  new.updated_at:=now();
  return new;
end $$;

create trigger whatsmedi_caregiver_grant_updated_at
before update on public.whatsmedi_caregiver_grants
for each row execute function public.whatsmedi_caregiver_grant_updated_at();

create function public.whatsmedi_caregiver_apply(
  p_account uuid,
  p_actor uuid,
  p_key text,
  p_operation text,
  p_payload jsonb,
  p_payload_sha256 text
)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,pg_temp
as $$
declare
  v_person uuid;
  v_caregiver uuid;
  v_grant public.whatsmedi_caregiver_grants%rowtype;
  v_prior public.whatsmedi_caregiver_commands%rowtype;
  v_permissions text[];
  v_expiry timestamptz;
  v_result jsonb;
  v_reason text;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  if p_key is null or length(p_key) not between 8 and 200
    or p_operation not in ('invite','accept','revoke')
    or jsonb_typeof(p_payload) <> 'object'
    or p_payload_sha256 is null or p_payload_sha256 !~ '^[a-f0-9]{64}$'
    or coalesce(p_payload->>'personId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Invalid caregiver command' using errcode='22023';
  end if;
  v_person:=(p_payload->>'personId')::uuid;
  if not exists(
    select 1 from public.whatsmedi_person_accounts
    where account_id=p_account and person_id=v_person and status='active'
  ) then
    raise exception 'Person outside active account' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('caregiver:'||p_account::text||':'||v_person::text||':'||p_key,0));
  select * into v_prior from public.whatsmedi_caregiver_commands
  where account_id=p_account and person_id=v_person and command_key=p_key;
  if found then
    if v_prior.actor_id <> p_actor
      or v_prior.operation <> ('caregiver.'||p_operation)
      or v_prior.payload_sha256 <> p_payload_sha256 then
      raise exception 'Caregiver idempotency key conflict' using errcode='23505';
    end if;
    return v_prior.result || jsonb_build_object('replayed',true);
  end if;

  if p_operation='invite' then
    perform public.whatsmedi_require_operator(p_account,p_actor,true);
    if nullif(trim(p_payload->>'caregiverUserId'),'') is null then
      raise exception 'Caregiver identity required' using errcode='22023';
    end if;
    begin
      v_caregiver:=(p_payload->>'caregiverUserId')::uuid;
    exception when others then
      raise exception 'Malformed caregiver identity' using errcode='22023';
    end;
    if v_caregiver=p_actor then
      raise exception 'Caregiver self-grant denied' using errcode='42501';
    end if;
    if not exists(select 1 from public.profiles where account_id=p_account and user_id=v_caregiver) then
      raise exception 'Verified caregiver account membership required' using errcode='42501';
    end if;
    if jsonb_typeof(p_payload->'permissions') <> 'array'
      or jsonb_array_length(p_payload->'permissions') not between 1 and 5
      or exists(
        select 1 from jsonb_array_elements_text(p_payload->'permissions') permission
        where permission not in (
          'VIEW_HEALTH_RECORDS','VIEW_REPORTS','VIEW_REQUEST_STATUS',
          'MANAGE_APPOINTMENTS','MANAGE_REMINDERS'
        )
      ) then
      raise exception 'Explicit caregiver permission allow-list required' using errcode='22023';
    end if;
    select array_agg(distinct permission order by permission)
      into v_permissions
    from jsonb_array_elements_text(p_payload->'permissions') permission;
    if cardinality(v_permissions) is null or cardinality(v_permissions)=0 then
      raise exception 'Caregiver permission required' using errcode='22023';
    end if;
    if p_payload ? 'expiresAt' and p_payload->>'expiresAt' is not null then
      begin
        v_expiry:=(p_payload->>'expiresAt')::timestamptz;
      exception when others then
        raise exception 'Malformed caregiver expiry' using errcode='22023';
      end;
      if v_expiry<=now() then
        raise exception 'Future caregiver expiry required' using errcode='22023';
      end if;
    end if;
    update public.whatsmedi_caregiver_grants
    set status='expired'
    where account_id=p_account and person_id=v_person and caregiver_user_id=v_caregiver
      and status in ('pending','active') and expires_at is not null and expires_at<=now();
    if exists(select 1 from public.whatsmedi_caregiver_grants
      where account_id=p_account and person_id=v_person and caregiver_user_id=v_caregiver
        and status in ('pending','active')) then
      raise exception 'Open caregiver grant already exists' using errcode='23505';
    end if;
    insert into public.whatsmedi_caregiver_grants(
      account_id,person_id,caregiver_user_id,grantor_user_id,permissions,expires_at
    ) values(p_account,v_person,v_caregiver,p_actor,v_permissions,v_expiry)
    returning * into v_grant;
    v_result:=jsonb_build_object(
      'grantId',v_grant.id,'personId',v_person,'caregiverUserId',v_caregiver,
      'status','pending','permissions',to_jsonb(v_permissions),'replayed',false
    );
  elsif p_operation='accept' then
    if coalesce(p_payload->>'grantId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Caregiver grant identifier required' using errcode='22023';
    end if;
    if not exists(select 1 from public.profiles where account_id=p_account and user_id=p_actor) then
      raise exception 'Verified caregiver account membership required' using errcode='42501';
    end if;
    select * into v_grant from public.whatsmedi_caregiver_grants
    where id=(p_payload->>'grantId')::uuid and account_id=p_account and person_id=v_person
    for update;
    if v_grant.id is null or v_grant.caregiver_user_id<>p_actor then
      raise exception 'Caregiver invitation access denied' using errcode='42501';
    end if;
    if v_grant.status='pending' and v_grant.expires_at is not null and v_grant.expires_at<=now() then
      update public.whatsmedi_caregiver_grants set status='expired' where id=v_grant.id;
      raise exception 'Caregiver invitation expired' using errcode='42501';
    end if;
    if v_grant.status<>'pending' then
      raise exception 'Pending caregiver invitation required' using errcode='22023';
    end if;
    update public.whatsmedi_caregiver_grants
    set status='active',accepted_at=now()
    where id=v_grant.id;
    v_result:=jsonb_build_object(
      'grantId',v_grant.id,'personId',v_person,'caregiverUserId',p_actor,
      'status','active','permissions',to_jsonb(v_grant.permissions),'replayed',false
    );
  else
    perform public.whatsmedi_require_operator(p_account,p_actor,true);
    if coalesce(p_payload->>'grantId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or nullif(trim(p_payload->>'reason'),'') is null
      or length(trim(p_payload->>'reason'))>1000 then
      raise exception 'Grant identifier and revocation reason required' using errcode='22023';
    end if;
    select * into v_grant from public.whatsmedi_caregiver_grants
    where id=(p_payload->>'grantId')::uuid and account_id=p_account and person_id=v_person
    for update;
    if v_grant.id is null then
      raise exception 'Caregiver grant outside account/person' using errcode='42501';
    end if;
    if v_grant.status not in ('pending','active') then
      raise exception 'Open caregiver grant required' using errcode='22023';
    end if;
    v_reason:=trim(p_payload->>'reason');
    update public.whatsmedi_caregiver_grants
    set status='revoked',revoked_at=now(),revoked_by=p_actor,revoked_reason=v_reason
    where id=v_grant.id;
    v_result:=jsonb_build_object(
      'grantId',v_grant.id,'personId',v_person,'caregiverUserId',v_grant.caregiver_user_id,
      'status','revoked','replayed',false
    );
  end if;

  insert into public.whatsmedi_caregiver_commands(
    account_id,person_id,command_key,actor_id,operation,payload_sha256,result
  ) values(
    p_account,v_person,p_key,p_actor,'caregiver.'||p_operation,p_payload_sha256,v_result
  );
  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(
    p_account,p_key,'caregiver.'||p_operation,
    jsonb_build_object(
      'personId',v_person,'actorId',p_actor,'grantId',v_result->>'grantId',
      'caregiverUserId',v_result->>'caregiverUserId','status',v_result->>'status'
    )
  );
  return v_result;
end $$;

create function public.whatsmedi_caregiver_assert_scope(
  p_account uuid,
  p_actor uuid,
  p_person uuid,
  p_permission text
)
returns void
language plpgsql
security definer
set search_path=pg_catalog,pg_temp
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  if p_permission not in (
    'VIEW_HEALTH_RECORDS','VIEW_REPORTS','VIEW_REQUEST_STATUS',
    'MANAGE_APPOINTMENTS','MANAGE_REMINDERS'
  ) then
    raise exception 'Explicit caregiver permission required' using errcode='22023';
  end if;
  if not exists(select 1 from public.profiles where account_id=p_account and user_id=p_actor) then
    raise exception 'Caregiver account membership required' using errcode='42501';
  end if;
  -- A caregiver grant is never standing authority after the subject's
  -- account/person membership has been deactivated.  Check this separately
  -- from the grant so revocation takes effect immediately without waiting for
  -- a background grant cleanup job.
  if not exists(
    select 1 from public.whatsmedi_person_accounts
    where account_id=p_account and person_id=p_person and status='active'
  ) then
    raise exception 'Person outside active account' using errcode='42501';
  end if;
  if not exists(
    select 1 from public.whatsmedi_caregiver_grants g
    where g.account_id=p_account and g.person_id=p_person and g.caregiver_user_id=p_actor
      and g.status='active' and (g.expires_at is null or g.expires_at>now())
      and p_permission=any(g.permissions)
  ) then
    raise exception 'Active caregiver scope required' using errcode='42501';
  end if;
end $$;

revoke all on function public.whatsmedi_caregiver_grant_updated_at(),
  public.whatsmedi_caregiver_apply(uuid,uuid,text,text,jsonb,text),
  public.whatsmedi_caregiver_assert_scope(uuid,uuid,uuid,text)
from public,anon,authenticated;
grant execute on function public.whatsmedi_caregiver_apply(uuid,uuid,text,text,jsonb,text),
  public.whatsmedi_caregiver_assert_scope(uuid,uuid,uuid,text)
to service_role;

notify pgrst,'reload schema';
commit;
