
drop policy if exists wm_bridge_bindings_customer_read on public.wm_bridge_bindings;

create policy wm_bridge_bindings_authorized_read
on public.wm_bridge_bindings
for select
to authenticated
using (
  exists (
    select 1
    from public.contacts c
    where c.id = wm_bridge_bindings.customer_id
      and c.account_id = wm_bridge_bindings.account_id
      and c.user_id = (select auth.uid())
  )
  or exists (
    select 1
    from public.profiles pr
    where pr.account_id = wm_bridge_bindings.account_id
      and pr.user_id = (select auth.uid())
      and pr.account_role::text in ('owner','admin')
  )
  or exists (
    select 1
    from public.profiles pr
    join public.whatsmedi_providers wp
      on wp.account_id = pr.account_id
     and wp.user_id = pr.user_id
     and wp.id = wm_bridge_bindings.provider_id
     and wp.active
     and wp.participation_status = 'active'
    where pr.account_id = wm_bridge_bindings.account_id
      and pr.user_id = (select auth.uid())
      and pr.account_role::text in ('agent','viewer')
  )
);

