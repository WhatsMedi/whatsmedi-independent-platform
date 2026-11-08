
create or replace function public.whatsmedi_require_self_consent(
  p_account uuid,
  p_person uuid,
  p_actor uuid,
  p_purpose text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  perform 1
  from public.profiles
  where account_id=p_account and user_id=p_actor;
  if not found then
    raise exception 'Authenticated account membership required' using errcode='42501';
  end if;

  perform 1
  from public.whatsmedi_person_accounts
  where account_id=p_account and person_id=p_person and status='active'
  for share;
  if not found then
    raise exception 'Active subject required' using errcode='42501';
  end if;

  perform 1
  from public.whatsmedi_seeker_person_bindings
  where account_id=p_account
    and user_id=p_actor
    and person_id=p_person
    and relationship='self'
    and status='active'
  for share;
  if not found then
    raise exception 'Active self binding required' using errcode='42501';
  end if;

  perform 1
  from public.whatsmedi_person_authorizations
  where account_id=p_account
    and person_id=p_person
    and actor_type='patient'
    and actor_id=p_actor::text
    and relationship='self'
    and purpose=p_purpose
    and status='active'
    and granted_at<=now()
    and (expires_at is null or expires_at>now())
  for share;
  if not found then
    raise exception 'Active self purpose consent required' using errcode='42501';
  end if;
end;
$$;

revoke execute on function public.whatsmedi_require_self_consent(uuid,uuid,uuid,text)
from public, anon, authenticated;
grant execute on function public.whatsmedi_require_self_consent(uuid,uuid,uuid,text)
to service_role;

