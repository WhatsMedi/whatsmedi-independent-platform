
begin;

create or replace function public.wm_bridge_provider_inbox(
  p_account uuid,
  p_actor uuid
) returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare
  result jsonb;
  v_role text;
begin
  if p_actor is distinct from auth.uid() and current_user <> 'service_role' then
    raise exception 'actor_scope_denied' using errcode='42501';
  end if;

  perform public.whatsmedi_require_permission(p_account,p_actor,'operations:read');

  select pr.account_role::text
    into v_role
  from public.profiles pr
  where pr.account_id=p_account
    and pr.user_id=p_actor
  limit 1;

  if v_role is null then
    raise exception 'operator_scope_denied' using errcode='42501';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'bindingId',r.binding_id,
      'requestId',r.id,
      'state',r.state,
      'sequence',r.sequence,
      'quote',r.quote,
      'paymentState',r.payment_state,
      'fulfilmentStage',r.fulfilment_stage,
      'exception',r.exception_state,
      'createdAt',r.created_at,
      'updatedAt',r.updated_at,
      'completedAt',r.completed_at
    ) order by r.created_at
  ),'[]'::jsonb)
  into result
  from public.wm_bridge_requests r
  join public.wm_bridge_bindings b
    on b.id=r.binding_id
   and b.account_id=r.account_id
  where r.account_id=p_account
    and (
      v_role in ('owner','admin')
      or exists (
        select 1
        from public.whatsmedi_providers wp
        where wp.account_id=p_account
          and wp.id=b.provider_id
          and wp.user_id=p_actor
          and wp.active
      )
    );

  return result;
end $$;

revoke all on function public.wm_bridge_provider_inbox(uuid,uuid)
from public,anon;

grant execute on function public.wm_bridge_provider_inbox(uuid,uuid)
to authenticated,service_role;

notify pgrst,'reload schema';
commit;

