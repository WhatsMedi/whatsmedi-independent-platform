-- Candidate only. Use the existing bridge projection and worker, without preview request columns.
begin;
create table public.wm_bridge_order_actions (
 event_id uuid primary key, request_id uuid not null references public.wm_bridge_requests(id),
 account_id uuid not null, actor_id uuid not null, fingerprint text not null,
 action text not null, detail jsonb not null, created_at timestamptz not null default now()
);
alter table public.wm_bridge_order_actions enable row level security;
revoke all on public.wm_bridge_order_actions from public,anon,authenticated,service_role;
alter table public.wm_bridge_requests add column if not exists payment_state text not null default 'EXTERNAL_CONFIRMATION_REQUIRED',
 add column if not exists fulfilment_stage text, add column if not exists exception_state jsonb;
create function public.wm_bridge_record_order_action(p_account uuid,p_actor uuid,p_request uuid,p_event_id uuid,p_fingerprint text,p_command jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 r public.wm_bridge_requests%rowtype; pr public.wm_bridge_projection%rowtype;
 old_event public.wm_bridge_order_actions%rowtype;
 op text:=p_command->>'action'; step text:=p_command->>'stage'; emit text;
 stages text[]:=array['PICKING','PHARMACIST_FINAL_CHECK','INVOICED','PACKED','READY_FOR_DISPATCH','DISPATCHED','OUT_FOR_DELIVERY','DELIVERED'];
begin
 if auth.role() is distinct from 'service_role' or p_request::text is distinct from p_command->>'requestId'
 or p_actor is null or p_event_id is null or p_fingerprint !~ '^[0-9a-f]{64}$' then raise insufficient_privilege; end if;
 perform public.whatsmedi_require_permission(p_account,p_actor,'operations:write');
 select * into strict r from public.wm_bridge_requests where id=p_request and account_id=p_account for update;
 perform pg_advisory_xact_lock(hashtextextended(r.binding_id::text||r.id::text,0));
 perform public.wm_bridge_authorize(r.account_id,r.customer_id,r.person_id,r.binding_id);
 if not exists(select 1 from public.wm_bridge_bindings b
 join public.whatsmedi_providers v on v.id=b.provider_id and v.account_id=b.account_id
 where b.id=r.binding_id and b.account_id=p_account and b.active and b.review_user_id=p_actor
 and b.review_verified_by<>p_actor and b.review_expires_at>now() and nullif(trim(b.review_credential_reference),'') is not null
 and v.active and v.participation_status='active' and v.professional_verification='verified'
 and v.mobile_verified_at is not null and v.verification_actor<>v.user_id and v.verification_expires_at>now()
 and nullif(trim(v.participation_reference),'') is not null and nullif(trim(v.verification_reference),'') is not null
 and (op='exception' or exists(select 1 from public.wm_bridge_reviews rev where rev.binding_id=b.id and rev.request_id=r.id and rev.reviewer_id=p_actor and rev.credential_reference=b.review_credential_reference)))
 then raise insufficient_privilege; end if;
 select * into old_event from public.wm_bridge_order_actions where event_id=p_event_id;
 if found then
 if old_event.request_id<>r.id or old_event.actor_id<>p_actor or old_event.fingerprint<>p_fingerprint then raise unique_violation; end if;
 return jsonb_build_object('replayed',true);
 end if;
 select * into strict pr from public.wm_bridge_projection where binding_id=r.binding_id and request_id=r.id and account_id=p_account for update;
 if r.exception_state is not null or pr.state in ('COMPLETED','EXCEPTION') or exists(select 1 from public.wm_bridge_outbox where binding_id=r.binding_id and request_id=r.id and sequence>pr.sequence) then raise insufficient_privilege; end if;
 if op='exception' and nullif(trim(p_command->>'reason'),'') is not null then
 update public.wm_bridge_requests set exception_state=jsonb_build_object('code',p_command->>'code') where id=r.id;
 emit:='EXCEPTION';
 elsif pr.state not in ('ORDERED','FULFILMENT') or not exists(select 1 from public.wm_bridge_quotes q where q.binding_id=r.binding_id and q.request_id=r.id and q.status='ACCEPTED' and q.total_minor>0) then raise insufficient_privilege;
 elsif op='payment-confirmation' and pr.state='ORDERED' and r.payment_state='EXTERNAL_CONFIRMATION_REQUIRED'
 and p_command->>'method' in ('COD','EXTERNAL_CONFIRMED') and nullif(trim(p_command->>'reference'),'') is not null then
 update public.wm_bridge_requests set payment_state=case when p_command->>'method'='COD' then 'COD_CONFIRMED' else 'EXTERNAL_CONFIRMED' end where id=r.id;
 elsif r.payment_state is null or r.payment_state not in ('COD_CONFIRMED','EXTERNAL_CONFIRMED') or nullif(trim(p_command#>>'{evidence,reference}'),'') is null then raise insufficient_privilege;
 elsif op='fulfilment' and array_position(stages,step)=(case when r.fulfilment_stage is null then 1 else array_position(stages,r.fulfilment_stage)+1 end) then
 update public.wm_bridge_requests set fulfilment_stage=step where id=r.id;
 if pr.state='ORDERED' then emit:='FULFILMENT';end if;
 elsif op='complete' and pr.state='FULFILMENT' and r.fulfilment_stage='DELIVERED' then emit:='COMPLETED';
 else raise insufficient_privilege; end if;
 insert into public.wm_bridge_order_actions(event_id,request_id,account_id,actor_id,fingerprint,action,detail)
 values(p_event_id,r.id,p_account,p_actor,p_fingerprint,op,p_command);
 if emit is not null then
 insert into public.wm_bridge_outbox(binding_id,account_id,event_id,request_id,sequence,state,fingerprint,payload)
 values(r.binding_id,p_account,p_event_id::text,r.id,pr.sequence+1,emit,p_fingerprint,'{}');
 end if;
 return jsonb_build_object('status',case when emit is null then 'DONE' else 'PENDING' end);
end $$;
revoke all on function public.wm_bridge_record_order_action(uuid,uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.wm_bridge_record_order_action(uuid,uuid,uuid,uuid,text,jsonb) to service_role;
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
    'createdAt',r.created_at,'state',pr.state,'acceptedQuote',aq.quote,'paymentState',r.payment_state,
    'latestEventAt',(select max(t.occurred_at) from public.wm_bridge_timeline t where t.binding_id=r.binding_id and t.request_id=r.id),
    'items',coalesce(r.payload->'items','[]'::jsonb),
    'documentIds',coalesce((select jsonb_agg(d.id order by d.id) from public.wm_bridge_documents d where d.request_id=r.id and d.account_id=r.account_id and d.customer_id=r.customer_id),'[]'::jsonb),
    'repeatEligible',pr.state='COMPLETED','requiresFreshReview',true,
    'priorPrescriptionReferencePresent',exists(select 1 from public.wm_bridge_documents d where d.request_id=r.id and d.account_id=r.account_id and d.customer_id=r.customer_id)
  ) order by coalesce((select max(t.occurred_at) from public.wm_bridge_timeline t where t.binding_id=r.binding_id and t.request_id=r.id),r.created_at) desc)
  from public.wm_bridge_requests r
  join public.wm_bridge_bindings b on b.id=r.binding_id and b.account_id=r.account_id and b.active
  join public.wm_bridge_projection pr on pr.binding_id=r.binding_id and pr.request_id=r.id and pr.account_id=r.account_id
  left join lateral (select jsonb_build_object('reference',q.reference,'version',q.version,'currency',q.currency,'totalMinor',q.total_minor,'expiresAt',q.expires_at,'status',q.status) quote from public.wm_bridge_quotes q where q.binding_id=r.binding_id and q.request_id=r.id and q.status='ACCEPTED' order by q.version desc limit 1) aq on true
  where r.account_id=v_account and r.customer_id=v_customer
 and exists(select 1 from public.whatsmedi_seeker_person_bindings sb where sb.account_id=r.account_id and sb.user_id=v_customer and sb.person_id=r.person_id and sb.relationship='self' and sb.status='active')
 and pr.state in ('ORDERED','FULFILMENT','CUSTOMER_APPROVED','PAYMENT_PENDING','COD_CONFIRMED','PAID','PICKING','PACKED','READY','DELIVERED','COMPLETED','EXCEPTION') and aq.quote is not null),'[]'::jsonb);
end $$;
revoke all on function public.wm_pharmacy_orders_read() from public,anon;
grant execute on function public.wm_pharmacy_orders_read() to authenticated,service_role;

commit;
