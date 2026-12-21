-- Review after referrals-candidate.sql. Private referral network only.
begin;
create table public.wm_referral_directory(
 provider_id uuid primary key references public.whatsmedi_providers(id),
 category text not null references public.whatsmedi_provider_types(code),
 label text not null check(length(trim(label)) between 2 and 120),
 approved_until timestamptz not null, approved_by uuid not null references auth.users(id)
);
create table public.wm_referral_transfers(
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null unique references public.whatsmedi_referral_suggestions(request_id),
 recipient uuid not null references public.wm_referral_directory(provider_id),
 consent_actor uuid not null, consent_at timestamptz not null default now(),
 consent_scope text not null default 'category_and_reference_v1',
 decision text not null default 'pending' check(decision in ('pending','accepted','declined','withdrawn')),
 decided_at timestamptz, decided_by uuid, withdrawn_at timestamptz
);
alter table public.wm_referral_directory enable row level security;
alter table public.wm_referral_transfers enable row level security;
create view public.wm_referral_eligible as
 select d.provider_id,d.category,d.label,v.account_id from public.wm_referral_directory d
 join public.whatsmedi_providers v on v.id=d.provider_id
 join public.whatsmedi_provider_activation_profiles a on a.provider_id=v.id and a.account_id=v.account_id and a.provider_type=d.category
 where d.approved_until>now() and d.approved_by<>v.user_id and a.lifecycle_state<>'paused'
 and v.active and v.participation_status='active' and v.professional_verification='verified'
 and v.mobile_verified_at is not null and v.verification_actor<>v.user_id and v.verification_expires_at>now()
 and nullif(trim(v.participation_reference),'') is not null and nullif(trim(v.verification_reference),'') is not null;
create view public.wm_referral_open as
 select t.id,t.recipient,t.decision,t.consent_at,s.category,e.account_id
 from public.wm_referral_transfers t join public.whatsmedi_referral_suggestions s on s.request_id=t.request_id
 join public.wm_referral_eligible e on e.provider_id=t.recipient and e.category=s.category
 join public.whatsmedi_provider_requests r on r.id=s.request_id and r.person_id=s.person_id and r.account_id=s.account_id and r.provider_id=s.provider_id
 join public.whatsmedi_providers source on source.id=s.provider_id and source.account_id=r.provider_account_id
 where s.state='interested' and r.state in ('accepted','completed') and t.withdrawn_at is null
 and source.active and source.participation_status='active' and source.professional_verification='verified' and source.verification_expires_at>now()
 and exists(select 1 from public.whatsmedi_seeker_person_bindings b where b.account_id=s.account_id and b.person_id=s.person_id and b.user_id=t.consent_actor and b.relationship='self' and b.status='active')
 and exists(select 1 from public.whatsmedi_person_accounts pa where pa.account_id=s.account_id and pa.person_id=s.person_id and pa.status='active')
 and exists(select 1 from public.whatsmedi_person_authorizations c where c.account_id=s.account_id and c.person_id=s.person_id and c.actor_type='patient' and c.actor_id in (s.person_id::text,t.consent_actor::text) and c.relationship='self' and c.purpose='care_coordination' and c.status='active' and c.granted_at<=t.consent_at and (c.expires_at is null or c.expires_at>now()));
revoke all on public.wm_referral_directory,public.wm_referral_transfers,public.wm_referral_open,public.wm_referral_eligible from public,anon,authenticated,service_role;
create function public.wm_referral_transfer(p_account uuid,p_actor uuid,p_provider uuid,p_person uuid,p_id uuid,p_target uuid,p_action text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare t public.wm_referral_transfers%rowtype; s public.whatsmedi_referral_suggestions%rowtype; items jsonb;
begin
 if auth.role() is distinct from 'service_role' or p_account is null or p_actor is null then raise insufficient_privilege; end if;
 if p_action in ('inbox','accepted','declined') then
  perform public.whatsmedi_supply_owner(p_account,p_actor,p_provider);
  if p_action<>'inbox' then
   perform public.whatsmedi_require_permission(p_account,p_actor,'operations:write');
   select * into strict t from public.wm_referral_transfers where id=p_id and recipient=p_provider for update;
   if not exists(select 1 from public.wm_referral_open where id=p_id and recipient=p_provider and account_id=p_account) or t.decision not in ('pending',p_action) then raise insufficient_privilege; end if;
   update public.wm_referral_transfers set decision=p_action,decided_by=p_actor,decided_at=now() where id=p_id and decision='pending';
  end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.consent_at desc),'[]') into items from
   (select id,category,decision,consent_at from public.wm_referral_open where recipient=p_provider and account_id=p_account order by (decision='pending') desc,consent_at desc limit 100) q;
  return jsonb_build_object('items',items);
 end if;
 if p_action not in ('options','send','withdraw') then raise insufficient_privilege; end if;
 if p_action<>'withdraw' then perform public.whatsmedi_referral_suggestion(p_account,p_actor,p_provider,p_person,p_id,'read',null); end if;
 select * into strict s from public.whatsmedi_referral_suggestions where request_id=p_id and state='interested' for update;
 if p_provider is null and (p_account is distinct from s.account_id or p_person is distinct from s.person_id or not exists(select 1 from public.whatsmedi_seeker_person_bindings where account_id=p_account and user_id=p_actor and person_id=p_person and relationship='self' and status='active')) then raise insufficient_privilege; end if;
 if p_provider is not null and p_action<>'options' then raise insufficient_privilege; end if;
 if p_action='send' then
  if not exists(select 1 from public.wm_referral_eligible where provider_id=p_target and category=s.category and provider_id<>s.provider_id) then raise insufficient_privilege; end if;
  insert into public.wm_referral_transfers(request_id,recipient,consent_actor) values(p_id,p_target,p_actor) on conflict(request_id) do nothing;
  if not exists(select 1 from public.wm_referral_open o join public.wm_referral_transfers x on x.id=o.id where x.request_id=p_id and x.recipient=p_target and x.consent_actor=p_actor) then raise insufficient_privilege; end if;
 elsif p_action='withdraw' then
  update public.wm_referral_transfers set withdrawn_at=now(),decision='withdrawn' where request_id=p_id and consent_actor=p_actor and withdrawn_at is null;
 end if;
 select * into t from public.wm_referral_transfers where request_id=p_id;
 if found then return jsonb_build_object('id',t.id,'decision',t.decision,'label',(select label from public.wm_referral_directory where provider_id=t.recipient)); end if;
 if p_provider is not null then return '{}'::jsonb; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',provider_id,'label',label) order by label),'[]') into items from public.wm_referral_eligible where category=s.category and provider_id<>s.provider_id;
 return jsonb_build_object('targets',items);
end $$;
revoke all on function public.wm_referral_transfer(uuid,uuid,uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.wm_referral_transfer(uuid,uuid,uuid,uuid,uuid,uuid,text) to service_role;
commit;
