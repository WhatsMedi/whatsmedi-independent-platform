-- Apply only after the pharmacy orders candidate. No browser access.
begin;
create table public.wm_checkout (
 request_id uuid primary key references public.wm_bridge_requests(id),
 receipt uuid unique not null default gen_random_uuid(),
 merchant text not null, amount bigint not null check(amount>0),
 gateway_order text unique, payment text unique, captured_at timestamptz,
 created_at timestamptz not null default now()
);
alter table public.wm_checkout enable row level security;
revoke all on public.wm_checkout from public,anon,authenticated,service_role;
create function public.wm_checkout_step(p_account uuid,p_person uuid,p_customer uuid,p_binding uuid,p_request uuid,p_merchant text,p_amount bigint,p_action text,p_order text,p_payment text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare r public.wm_bridge_requests%rowtype; c public.wm_checkout%rowtype; fresh boolean:=false;
begin
 if auth.role() is distinct from 'service_role' then raise insufficient_privilege; end if;
 select * into strict r from public.wm_bridge_requests where id=p_request and account_id=p_account and customer_id=p_customer and person_id=p_person and binding_id=p_binding for update;
 perform public.wm_bridge_authorize(p_account,p_customer,p_person,p_binding);
 select * into c from public.wm_checkout where request_id=r.id for update;
 if c.request_id is not null and (c.merchant is distinct from p_merchant or c.amount is distinct from p_amount) then raise insufficient_privilege; end if;
 if c.payment is not null and p_action='capture' and c.payment is distinct from p_payment then raise unique_violation; end if;
 if c.payment is not null then return jsonb_build_object('paid',true); end if;
 if r.payment_state is distinct from 'EXTERNAL_CONFIRMATION_REQUIRED' or r.exception_state is not null
 or not exists(select 1 from public.wm_bridge_projection where request_id=r.id and binding_id=p_binding and state='ORDERED')
 or not exists(select 1 from public.wm_bridge_quotes where binding_id=p_binding and request_id=r.id and status='ACCEPTED' and currency='INR' and total_minor=p_amount)
 then raise insufficient_privilege; end if;
 if c.request_id is not null and c.gateway_order is null and c.created_at<now()-interval '3 minutes' and p_action='start' then
 update public.wm_checkout set receipt=gen_random_uuid(),created_at=now() where request_id=r.id returning * into c;
 fresh:=true;
 elsif c.request_id is null and p_action='start' then
 insert into public.wm_checkout(request_id,merchant,amount)values(r.id,p_merchant,p_amount) returning * into c;
 fresh:=true;
 elsif p_action='bind' and p_payment=c.receipt::text and c.gateway_order is null and p_order ~ '^order_[A-Za-z0-9]+$' then
 update public.wm_checkout set gateway_order=p_order where request_id=r.id returning * into strict c;
 elsif p_action='capture' and c.gateway_order=p_order and p_payment ~ '^pay_[A-Za-z0-9]+$' then
 update public.wm_checkout set payment=p_payment,captured_at=now() where request_id=r.id;
 update public.wm_bridge_requests set payment_state='EXTERNAL_CONFIRMED' where id=r.id;
 return jsonb_build_object('paid',true);
 elsif p_action not in ('start','status') then raise insufficient_privilege;
 end if;
 return jsonb_build_object('receipt',c.receipt,'order',c.gateway_order,'fresh',fresh,'paid',false);
end $$;
revoke all on function public.wm_checkout_step(uuid,uuid,uuid,uuid,uuid,text,bigint,text,text,text) from public,anon,authenticated;
grant execute on function public.wm_checkout_step(uuid,uuid,uuid,uuid,uuid,text,bigint,text,text,text) to service_role;
-- Manual confirmation or a concurrent state change cannot replace an open gateway payment.
create function public.wm_checkout_guard() returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 delete from public.wm_checkout where request_id=new.id and gateway_order is null and created_at<now()-interval '3 minutes';
 if exists(select 1 from public.wm_checkout where request_id=new.id and payment is null) then raise insufficient_privilege; end if;
 return new;
end $$;
revoke all on function public.wm_checkout_guard() from public,anon,authenticated;
create trigger wm_checkout_guard before update of payment_state,exception_state on public.wm_bridge_requests for each row execute function public.wm_checkout_guard();
create function public.wm_checkout_notification(p_merchant text,p_binding uuid,p_order text,p_payment text,p_amount bigint)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare r public.wm_bridge_requests%rowtype;
begin
 if auth.role() is distinct from 'service_role' then raise insufficient_privilege; end if;
 select req.* into r from public.wm_checkout c join public.wm_bridge_requests req on req.id=c.request_id
 where c.gateway_order=p_order and c.merchant=p_merchant and req.binding_id=p_binding;
 if not found then return jsonb_build_object('ignored',true); end if;
 return public.wm_checkout_step(r.account_id,r.person_id,r.customer_id,p_binding,r.id,p_merchant,p_amount,'capture',p_order,p_payment);
end $$;
revoke all on function public.wm_checkout_notification(text,uuid,text,text,bigint) from public,anon,authenticated;
grant execute on function public.wm_checkout_notification(text,uuid,text,text,bigint) to service_role;
commit;
