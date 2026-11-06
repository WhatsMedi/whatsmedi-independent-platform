-- Canonical, authenticated invitation creation for account membership.
begin;

create extension if not exists pgcrypto;

create or replace function public.create_account_invitation(
  p_account_id uuid,
  p_email text,
  p_role account_role_enum default 'agent',
  p_expires_at timestamptz default now() + interval '7 days'
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_actor uuid := auth.uid();
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_hash text := encode(extensions.digest(v_token, 'sha256'), 'hex');
  v_id uuid;
begin
  if v_actor is null then raise exception 'Unauthorized' using errcode = '42501'; end if;
  if p_role = 'owner' then raise exception 'Owner invitations are not permitted' using errcode = '42501'; end if;
  if p_expires_at <= now() then raise exception 'Invitation expiry must be in the future' using errcode = '22023'; end if;
  if not exists (
    select 1 from public.profiles
    where user_id = v_actor and account_id = p_account_id and account_role in ('owner','admin')
  ) then raise exception 'Account invitation authority required' using errcode = '42501'; end if;

  insert into public.account_invitations(account_id, token_hash, role, created_by_user_id, label, expires_at)
  values (p_account_id, v_hash, p_role, v_actor, nullif(trim(p_email), ''), p_expires_at)
  returning id into v_id;

  return jsonb_build_object('invitationId', v_id, 'token', v_token, 'expiresAt', p_expires_at, 'role', p_role);
end;
$$;

revoke all on function public.create_account_invitation(uuid,text,account_role_enum,timestamptz) from public, anon, authenticated;
grant execute on function public.create_account_invitation(uuid,text,account_role_enum,timestamptz) to authenticated;

commit;
