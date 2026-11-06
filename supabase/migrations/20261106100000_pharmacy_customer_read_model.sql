create or replace function public.wm_bridge_customer_read(p_account uuid,p_customer uuid,p_person uuid,p_request uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare req public.wm_bridge_requests%rowtype; projection public.wm_bridge_projection%rowtype;
begin
 select * into req from public.wm_bridge_requests where id=p_request and account_id=p_account and customer_id=p_customer and person_id=p_person;
 if not found then raise exception 'request_denied' using errcode='42501'; end if;
 perform public.wm_bridge_authorize(p_account,p_customer,p_person,req.binding_id);
 select * into projection from public.wm_bridge_projection where binding_id=req.binding_id and request_id=req.id and account_id=p_account;
 return jsonb_build_object(
  'request',jsonb_build_object('id',req.id,'createdAt',req.created_at,'payload',req.payload),
  'projection',case when projection.request_id is null then null else jsonb_build_object('state',projection.state,'sequence',projection.sequence,'eventId',projection.event_id) end,
  'quotes',coalesce((select jsonb_agg(jsonb_build_object('reference',q.reference,'version',q.version,'currency',q.currency,'totalMinor',q.total_minor,'expiresAt',q.expires_at,'status',q.status,'acceptedAt',q.accepted_at) order by q.version) from public.wm_bridge_quotes q where q.binding_id=req.binding_id and q.request_id=req.id),'[]'::jsonb),
  'timeline',coalesce((select jsonb_agg(jsonb_build_object('state',t.state,'sequence',t.sequence,'occurredAt',t.occurred_at,'eventId',t.event_id) order by t.sequence) from public.wm_bridge_timeline t where t.binding_id=req.binding_id and t.request_id=req.id),'[]'::jsonb),
  'paymentState','EXTERNAL_CONFIRMATION_REQUIRED'
 );
end $$;
revoke all on function public.wm_bridge_customer_read(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.wm_bridge_customer_read(uuid,uuid,uuid,uuid) to service_role;
