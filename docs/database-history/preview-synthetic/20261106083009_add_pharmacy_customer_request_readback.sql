
begin;

create or replace function public.wm_bridge_customer_requests()
returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare
  p jsonb;
  v_account uuid;
  v_customer uuid;
  v_person uuid;
  v_binding uuid;
  rows jsonb;
begin
  p:=public.wm_bridge_resolve_principal();
  v_account:=(p->>'accountId')::uuid;
  v_customer:=(p->>'customerId')::uuid;
  v_person:=(p->>'personId')::uuid;
  v_binding:=(p->>'bindingId')::uuid;

  select coalesce(jsonb_agg(jsonb_build_object(
    'requestId',r.id,
    'state',r.state,
    'sequence',r.sequence,
    'quote',r.quote,
    'acceptedQuote',r.accepted_quote,
    'paymentState',r.payment_state,
    'fulfilmentStage',r.fulfilment_stage,
    'exception',r.exception_state,
    'createdAt',r.created_at,
    'updatedAt',r.updated_at,
    'completedAt',r.completed_at
  ) order by r.created_at desc),'[]'::jsonb)
  into rows
  from public.wm_bridge_requests r
  where r.account_id=v_account
    and r.customer_id=v_customer
    and r.person_id=v_person
    and r.binding_id=v_binding;

  return rows;
end $$;

revoke all on function public.wm_bridge_customer_requests()
from public,anon;

grant execute on function public.wm_bridge_customer_requests()
to authenticated,service_role;

notify pgrst,'reload schema';
commit;

