
begin;

create or replace function public.wm_bridge_resolve_principal()
returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare
  v_uid uuid:=auth.uid();
  v_account uuid;
  v_customer uuid;
  v_person uuid;
  v_binding public.wm_bridge_bindings%rowtype;
begin
  if v_uid is null then
    raise exception 'authentication_required' using errcode='42501';
  end if;

  select p.account_id into v_account
  from public.profiles p
  where p.user_id=v_uid
  limit 1;

  if v_account is null then
    raise exception 'identity_scope_denied' using errcode='42501';
  end if;

  select c.id,m.person_id into v_customer,v_person
  from public.contacts c
  join public.whatsmedi_wacrm_contact_mappings m
    on m.account_id=c.account_id and m.wacrm_contact_id=c.id
  join public.whatsmedi_person_accounts pa
    on pa.account_id=m.account_id and pa.person_id=m.person_id and pa.status='active'
  where c.account_id=v_account and c.user_id=v_uid
  order by c.created_at nulls last,c.id
  limit 1;

  if v_customer is null or v_person is null then
    raise exception 'customer_identity_unresolved' using errcode='42501';
  end if;

  select b.* into v_binding
  from public.wm_bridge_bindings b
  where b.account_id=v_account
    and b.customer_id=v_customer
    and b.person_id=v_person
    and b.active
  order by b.created_at
  limit 1;

  if v_binding.id is null then
    raise exception 'binding_denied' using errcode='42501';
  end if;

  return jsonb_build_object(
    'userId',v_uid,
    'accountId',v_account,
    'customerId',v_customer,
    'personId',v_person,
    'bindingId',v_binding.id,
    'providerId',v_binding.provider_id,
    'serviceId',v_binding.service_id
  );
end $$;

revoke all on function public.wm_bridge_resolve_principal() from public,anon;
grant execute on function public.wm_bridge_resolve_principal() to authenticated,service_role;

notify pgrst,'reload schema';
commit;

