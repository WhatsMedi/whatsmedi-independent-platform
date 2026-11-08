
create or replace function public.wm_pharmacy_orders_read()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare
  p jsonb;
  v_account uuid;
  v_customer uuid;
  v_person uuid;
  v_binding uuid;
begin
  p := public.wm_bridge_resolve_principal();
  v_account := (p->>'accountId')::uuid;
  v_customer := (p->>'customerId')::uuid;
  v_person := (p->>'personId')::uuid;
  v_binding := (p->>'bindingId')::uuid;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'orderId', r.id,
        'requestId', r.id,
        'sourceRequestId', r.id,
        'providerId', b.provider_id,
        'bindingId', r.binding_id,
        'createdAt', r.created_at,
        'state', r.state,
        'acceptedQuote', r.accepted_quote,
        'paymentState', r.payment_state,
        'latestEventAt', (
          select max(e.created_at)
          from public.wm_bridge_events e
          where e.account_id = r.account_id
            and e.request_id = r.id
        ),
        'items', coalesce(r.request_payload->'items', '[]'::jsonb),
        'documentIds', coalesce(r.document_ids, '[]'::jsonb),
        'repeatEligible', (
          r.state = 'COMPLETED'
          and r.fulfilment_stage = 'DELIVERED'
        ),
        'requiresFreshReview', true,
        'priorPrescriptionReferencePresent', (
          jsonb_typeof(coalesce(r.document_ids, '[]'::jsonb)) = 'array'
          and jsonb_array_length(coalesce(r.document_ids, '[]'::jsonb)) > 0
        )
      )
      order by coalesce((
        select max(e.created_at)
        from public.wm_bridge_events e
        where e.account_id = r.account_id
          and e.request_id = r.id
      ), r.created_at) desc
    )
    from public.wm_bridge_requests r
    join public.wm_bridge_bindings b
      on b.id = r.binding_id
     and b.account_id = r.account_id
     and b.active
    where r.account_id = v_account
      and r.customer_id = v_customer
      and r.person_id = v_person
      and r.binding_id = v_binding
      and r.state in ('ORDERED','FULFILMENT','COMPLETED','EXCEPTION','CANCELLED')
      and r.accepted_quote is not null
  ), '[]'::jsonb);
end
$$;

revoke all on function public.wm_pharmacy_orders_read() from public, anon;
grant execute on function public.wm_pharmacy_orders_read() to authenticated, service_role;

notify pgrst, 'reload schema';

