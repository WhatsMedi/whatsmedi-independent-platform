create or replace function public.wm_pharmacy_orders_read()
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare v_account uuid; v_customer uuid := auth.uid();
begin
  if v_customer is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select p.account_id into v_account from public.profiles p where p.user_id=v_customer limit 1;
  if v_account is null then raise exception 'seeker_principal_unresolved' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'orderId',r.id,'requestId',r.id,'sourceRequestId',r.id,'providerId',b.provider_id,'bindingId',r.binding_id,
    'createdAt',r.created_at,'state',pr.state,'acceptedQuote',aq.quote,'paymentState','EXTERNAL_CONFIRMATION_REQUIRED',
    'latestEventAt',(select max(t.occurred_at) from public.wm_bridge_timeline t where t.binding_id=r.binding_id and t.request_id=r.id),
    'items',coalesce(r.payload->'items','[]'::jsonb),
    'documentIds',coalesce((select jsonb_agg(d.id order by d.id) from public.wm_bridge_documents d where d.request_id=r.id and d.account_id=r.account_id and d.customer_id=r.customer_id),'[]'::jsonb),
    'repeatEligible',true,'requiresFreshReview',true,
    'priorPrescriptionReferencePresent',exists(select 1 from public.wm_bridge_documents d where d.request_id=r.id and d.account_id=r.account_id and d.customer_id=r.customer_id)
  ) order by coalesce((select max(t.occurred_at) from public.wm_bridge_timeline t where t.binding_id=r.binding_id and t.request_id=r.id),r.created_at) desc)
  from public.wm_bridge_requests r
  join public.wm_bridge_bindings b on b.id=r.binding_id and b.account_id=r.account_id and b.active
  join public.wm_bridge_projection pr on pr.binding_id=r.binding_id and pr.request_id=r.id and pr.account_id=r.account_id
  left join lateral (select jsonb_build_object('reference',q.reference,'version',q.version,'currency',q.currency,'totalMinor',q.total_minor,'expiresAt',q.expires_at,'status',q.status) quote from public.wm_bridge_quotes q where q.binding_id=r.binding_id and q.request_id=r.id and q.status='ACCEPTED' order by q.version desc limit 1) aq on true
  where r.account_id=v_account and r.customer_id=v_customer and pr.state in ('CUSTOMER_APPROVED','PAYMENT_PENDING','COD_CONFIRMED','PAID','PICKING','PACKED','READY','DELIVERED','COMPLETED','EXCEPTION') and aq.quote is not null),'[]'::jsonb);
end $$;
revoke all on function public.wm_pharmacy_orders_read() from public,anon;
grant execute on function public.wm_pharmacy_orders_read() to authenticated,service_role;


