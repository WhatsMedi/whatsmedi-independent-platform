
create or replace function public.wm_bridge_can_read_binding(
  p_account uuid,
  p_customer uuid,
  p_provider uuid
) returns boolean
language plpgsql
security definer
set search_path to 'pg_catalog','public','auth','pg_temp'
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return false;
  end if;

  if exists (
    select 1
    from public.contacts c
    where c.id = p_customer
      and c.account_id = p_account
      and c.user_id = v_uid
  ) then
    return true;
  end if;

  if exists (
    select 1
    from public.profiles pr
    where pr.account_id = p_account
      and pr.user_id = v_uid
      and pr.account_role::text in ('owner','admin')
  ) then
    return true;
  end if;

  if exists (
    select 1
    from public.profiles pr
    join public.whatsmedi_providers wp
      on wp.account_id = pr.account_id
     and wp.user_id = pr.user_id
     and wp.id = p_provider
     and wp.active
     and wp.participation_status = 'active'
    where pr.account_id = p_account
      and pr.user_id = v_uid
      and pr.account_role::text in ('agent','viewer')
  ) then
    return true;
  end if;

  return false;
end $$;

revoke execute on function public.wm_bridge_can_read_binding(uuid,uuid,uuid) from public, anon;
grant execute on function public.wm_bridge_can_read_binding(uuid,uuid,uuid) to authenticated, service_role;

drop policy if exists wm_bridge_bindings_authorized_read on public.wm_bridge_bindings;

create policy wm_bridge_bindings_authorized_read
on public.wm_bridge_bindings
for select
to authenticated
using (
  public.wm_bridge_can_read_binding(account_id, customer_id, provider_id)
);

