-- Review with the current provider inbox contract before applying.
begin;
create table public.whatsmedi_referral_suggestions(
 request_id uuid primary key references public.whatsmedi_provider_requests(id),
 provider_id uuid not null, person_id uuid not null, account_id uuid not null,
 suggested_by uuid not null, category text not null,
 state text not null default 'suggested' check(state in ('suggested','interested','declined')),
 created_at timestamptz not null default now(), decided_at timestamptz, decided_by uuid
);
alter table public.whatsmedi_referral_suggestions enable row level security;
revoke all on public.whatsmedi_referral_suggestions from public,anon,authenticated,service_role;
create function public.whatsmedi_referral_suggestion(p_account uuid,p_actor uuid,p_provider uuid,p_person uuid,p_request uuid,p_action text,p_category text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare r public.whatsmedi_provider_requests%rowtype; s public.whatsmedi_referral_suggestions%rowtype;
begin
 if auth.role() is distinct from 'service_role' or p_actor is null or p_account is null then raise insufficient_privilege; end if;
 select * into strict r from public.whatsmedi_provider_requests where id=p_request and state in ('accepted','completed') for update;
 if not exists(select 1 from public.whatsmedi_person_accounts where account_id=r.account_id and person_id=r.person_id and status='active')
 or not exists(select 1 from public.whatsmedi_person_authorizations where account_id=r.account_id and person_id=r.person_id and actor_type='patient' and actor_id=r.person_id::text and relationship='self' and purpose='appointment_booking' and status='active' and granted_at<=now() and (expires_at is null or expires_at>now())) then raise insufficient_privilege; end if;
 if p_provider is not null then
  if r.provider_account_id is distinct from p_account or r.provider_id is distinct from p_provider then raise insufficient_privilege; end if;
  perform public.whatsmedi_supply_owner(p_account,p_actor,p_provider);
  if p_action='suggest' then
   perform public.whatsmedi_require_permission(p_account,p_actor,'operations:write');
   insert into public.whatsmedi_referral_suggestions(request_id,provider_id,person_id,account_id,suggested_by,category)
   values(r.id,r.provider_id,r.person_id,r.account_id,p_actor,p_category) on conflict(request_id) do nothing;
  elsif p_action<>'read' then raise insufficient_privilege; end if;
 else
  if r.account_id is distinct from p_account or r.person_id is distinct from p_person or not exists(
   select 1 from public.whatsmedi_seeker_person_bindings where account_id=p_account and person_id=p_person and user_id=p_actor and relationship='self' and status='active'
  ) then raise insufficient_privilege; end if;
  if p_action in ('interested','declined') then
   update public.whatsmedi_referral_suggestions set state=p_action,decided_at=now(),decided_by=p_actor
   where request_id=r.id and person_id=p_person and account_id=p_account and provider_id=r.provider_id and state='suggested';
  elsif p_action<>'read' then raise insufficient_privilege; end if;
 end if;
 select * into s from public.whatsmedi_referral_suggestions where request_id=r.id and account_id=r.account_id and person_id=r.person_id and provider_id=r.provider_id;
 if (p_action='suggest' and s.category is distinct from p_category) or (p_action in ('interested','declined') and s.state is distinct from p_action) then raise exception 'Referral changed'; end if;
 return jsonb_build_object('state',s.state,'category',s.category);
end $$;
revoke all on function public.whatsmedi_referral_suggestion(uuid,uuid,uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.whatsmedi_referral_suggestion(uuid,uuid,uuid,uuid,uuid,text,text) to service_role;
commit;
