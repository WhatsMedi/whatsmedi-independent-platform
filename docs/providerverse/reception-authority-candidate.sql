-- REVIEW ONLY. Not a migration. No hosted application.
begin;
create table public.whatsmedi_reception_delegations (
  account_id uuid not null,
  provider_id uuid not null,
  service_id uuid not null references public.whatsmedi_services(id),
  actor_id uuid not null references auth.users(id),
  granted_by uuid not null references auth.users(id),
  granted_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  primary key(account_id,provider_id,service_id,actor_id),
  foreign key(account_id,provider_id) references public.whatsmedi_providers(account_id,id),
  check(actor_id<>granted_by),
  check(expires_at>granted_at and expires_at<=granted_at+interval '24 hours'),
  check(revoked_at is null or revoked_at>=granted_at)
);
alter table public.whatsmedi_reception_delegations enable row level security;
revoke all on public.whatsmedi_reception_delegations from public,anon,authenticated;
grant select,insert,update on public.whatsmedi_reception_delegations to service_role;

-- Must run within the same transaction as a future invoker queue command.
-- This is NOT an authorization token for a later operation.
create function public.whatsmedi_reception_authorize(
 p_account uuid,p_provider uuid,p_service uuid,p_actor uuid,p_action text
) returns text language plpgsql security invoker set search_path=pg_catalog,pg_temp as $reception_authority$
declare
  v_owner uuid;
  v_role text;
  v_reception boolean;
  v_staff text;
  v_grant public.whatsmedi_reception_delegations%rowtype;
begin
  if current_user <> 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
  if p_action is null or p_action not in ('READ_QUEUE','CHECK_IN','CALL','CANCEL','NO_SHOW','START','COMPLETE') then raise exception 'Unknown reception action' using errcode='22023'; end if;
  select p.user_id into v_owner from public.whatsmedi_providers p join auth.users u on u.id=p.user_id
    where p.account_id=p_account and p.id=p_provider and p.active and p.mobile_verified_at is not null and u.phone_confirmed_at is not null
    for share of p,u;
  if not found then raise exception 'Reception authority denied' using errcode='42501'; end if;
  select p.account_role::text into v_role from public.profiles p where p.account_id=p_account and p.user_id=p_actor for share;
  if not found then raise exception 'Reception authority denied' using errcode='42501'; end if;
  select sp.reception_enabled into v_reception from public.whatsmedi_services s
    join public.whatsmedi_provider_service_profiles sp on sp.service_id=s.id and sp.account_id=s.account_id and sp.provider_id=s.provider_id
    where s.id=p_service and s.account_id=p_account and s.provider_id=p_provider and s.active and sp.active and sp.queue_enabled
    for share of s,sp;
  if not found then raise exception 'Reception authority denied' using errcode='42501'; end if;
  if v_owner=p_actor and v_role in ('owner','admin','agent') then return 'owner'; end if;
  if v_role is distinct from 'agent' or v_reception is distinct from true or p_action in ('START','COMPLETE') then
    raise exception 'Reception authority denied' using errcode='42501';
  end if;
  select role into v_staff from public.whatsmedi_staff_roles where account_id=p_account and user_id=p_actor for share;
  if not found or v_staff is distinct from 'front_desk' then raise exception 'Reception authority denied' using errcode='42501'; end if;
  select * into v_grant from public.whatsmedi_reception_delegations
    where account_id=p_account and provider_id=p_provider and service_id=p_service and actor_id=p_actor for share;
  if not found or v_grant.granted_by is distinct from v_owner or v_grant.revoked_at is not null or v_grant.expires_at<=clock_timestamp() then
    raise exception 'Reception authority denied' using errcode='42501';
  end if;
  return 'reception';
end;
$reception_authority$;
revoke all on function public.whatsmedi_reception_authorize(uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.whatsmedi_reception_authorize(uuid,uuid,uuid,uuid,text) to service_role;

create function public.whatsmedi_reception_manage(
 p_account uuid,p_provider uuid,p_service uuid,p_owner uuid,p_staff uuid,p_action text,p_expires timestamptz default null
) returns jsonb language plpgsql security invoker set search_path=pg_catalog,pg_temp as $reception_manage$
declare v_owner uuid; v_role text; v_now timestamptz;
begin
  if current_user <> 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
  if p_action is null or p_action not in ('grant','revoke') or p_staff is null or p_staff=p_owner then raise exception 'Invalid delegation command' using errcode='22023'; end if;
  select user_id into v_owner from public.whatsmedi_providers where id=p_provider and account_id=p_account for update;
  if not found or v_owner is distinct from p_owner then raise exception 'Provider ownership required' using errcode='42501'; end if;
  select account_role::text into v_role from public.profiles where account_id=p_account and user_id=p_owner for share;
  if not found or v_role is null or v_role not in ('owner','admin','agent') then raise exception 'Provider membership required' using errcode='42501'; end if;
  if p_action='grant' then
    perform public.whatsmedi_reception_authorize(p_account,p_provider,p_service,p_owner,'READ_QUEUE');
    perform 1 from public.profiles p join public.whatsmedi_staff_roles s on s.account_id=p.account_id and s.user_id=p.user_id
      where p.account_id=p_account and p.user_id=p_staff and p.account_role::text='agent' and s.role='front_desk' for share of p,s;
    if not found then raise exception 'Explicit front desk membership required' using errcode='42501'; end if;
    perform 1 from public.whatsmedi_provider_service_profiles where account_id=p_account and provider_id=p_provider and service_id=p_service and reception_enabled for share;
    if not found then raise exception 'Reception mode required' using errcode='42501'; end if;
    v_now:=clock_timestamp();
    if p_expires is null or p_expires<=v_now or p_expires>v_now+interval '24 hours' then raise exception 'Delegation expiry must be within 24 hours' using errcode='22023'; end if;
    insert into public.whatsmedi_reception_delegations(account_id,provider_id,service_id,actor_id,granted_by,granted_at,expires_at)
      values(p_account,p_provider,p_service,p_staff,p_owner,v_now,p_expires)
      on conflict(account_id,provider_id,service_id,actor_id) do update set granted_by=excluded.granted_by,granted_at=excluded.granted_at,expires_at=excluded.expires_at,revoked_at=null;
  else
    if p_expires is not null then raise exception 'Unexpected expiry' using errcode='22023'; end if;
    update public.whatsmedi_reception_delegations set revoked_at=coalesce(revoked_at,clock_timestamp())
      where account_id=p_account and provider_id=p_provider and service_id=p_service and actor_id=p_staff;
    if not found then raise exception 'Delegation unavailable' using errcode='42501'; end if;
  end if;
  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,gen_random_uuid()::text,'provider.reception.'||p_action,jsonb_build_object('actorId',p_owner,'providerId',p_provider,'serviceId',p_service,'staffId',p_staff));
  return jsonb_build_object('action',p_action,'applied',true);
end;
$reception_manage$;
revoke all on function public.whatsmedi_reception_manage(uuid,uuid,uuid,uuid,uuid,text,timestamptz) from public,anon,authenticated;
grant execute on function public.whatsmedi_reception_manage(uuid,uuid,uuid,uuid,uuid,text,timestamptz) to service_role;
commit;
