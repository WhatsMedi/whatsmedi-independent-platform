-- Additive CareCircle M1: independent-provider relationship records only.
-- No CRM, patient, prescription, document, finance, listing or commerce access is granted.
begin;

create table public.whatsmedi_care_circles (
 id uuid primary key default gen_random_uuid(),
 owner_account_id uuid not null references public.accounts(id),
 owner_provider_id uuid not null unique,
 name text not null check(length(trim(name)) between 2 and 120),
 description text not null default '' check(length(description) <= 1000),
 branding jsonb not null default '{}'::jsonb check(jsonb_typeof(branding)='object'),
 status text not null default 'active' check(status in ('active','paused')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(owner_account_id,owner_provider_id) references public.whatsmedi_providers(account_id,id)
);
create table public.whatsmedi_care_circle_memberships (
 id uuid primary key default gen_random_uuid(),
 care_circle_id uuid not null references public.whatsmedi_care_circles(id) on delete restrict,
 member_account_id uuid not null references public.accounts(id),
 member_provider_id uuid not null,
 role text not null check(role in ('owner','member')),
 joined_at timestamptz not null default now(),
 left_at timestamptz,
 unique(care_circle_id,member_provider_id),
 foreign key(member_account_id,member_provider_id) references public.whatsmedi_providers(account_id,id)
);
create unique index whatsmedi_care_circle_active_member on public.whatsmedi_care_circle_memberships(care_circle_id,member_provider_id) where left_at is null;
create table public.whatsmedi_care_circle_invitations (
 id uuid primary key default gen_random_uuid(),
 care_circle_id uuid not null references public.whatsmedi_care_circles(id) on delete restrict,
 invited_account_id uuid not null references public.accounts(id),
 invited_provider_id uuid not null,
 invited_by uuid not null references auth.users(id),
 status text not null default 'pending' check(status in ('pending','accepted','declined','revoked')),
 created_at timestamptz not null default now(), decided_at timestamptz, decision_reason text,
 foreign key(invited_account_id,invited_provider_id) references public.whatsmedi_providers(account_id,id)
);
create unique index whatsmedi_care_circle_pending_invite on public.whatsmedi_care_circle_invitations(care_circle_id,invited_provider_id) where status='pending';
do $$ declare t text; begin foreach t in array array['care_circles','care_circle_memberships','care_circle_invitations'] loop execute format('alter table public.whatsmedi_%I enable row level security',t); execute format('revoke all on public.whatsmedi_%I from anon,authenticated',t); execute format('grant all on public.whatsmedi_%I to service_role',t); end loop; end $$;

create function public.whatsmedi_care_circle_create(p_account uuid,p_actor uuid,p_name text,p_description text,p_branding jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare owner_provider uuid; circle uuid;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,true);
 select id into owner_provider from public.whatsmedi_providers where account_id=p_account and user_id=p_actor;
 if owner_provider is null then raise exception 'Owned provider required' using errcode='42501'; end if;
 if exists(select 1 from public.whatsmedi_care_circles where owner_provider_id=owner_provider) then raise exception 'CareCircle already exists for this provider' using errcode='23505'; end if;
 insert into public.whatsmedi_care_circles(owner_account_id,owner_provider_id,name,description,branding) values(p_account,owner_provider,trim(p_name),coalesce(trim(p_description),''),coalesce(p_branding,'{}'::jsonb)) returning id into circle;
 insert into public.whatsmedi_care_circle_memberships(care_circle_id,member_account_id,member_provider_id,role) values(circle,p_account,owner_provider,'owner');
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,gen_random_uuid()::text,'carecircle.created',jsonb_build_object('actorId',p_actor,'careCircleId',circle,'ownerProviderId',owner_provider));
 return jsonb_build_object('careCircleId',circle,'status','active');
end $$;

create function public.whatsmedi_care_circle_invite(p_account uuid,p_actor uuid,p_circle uuid,p_target uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare target_account uuid; invite uuid;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,true);
 if not exists(select 1 from public.whatsmedi_care_circles where id=p_circle and owner_account_id=p_account and owner_provider_id in (select id from public.whatsmedi_providers where account_id=p_account and user_id=p_actor)) then raise exception 'CareCircle owner required' using errcode='42501'; end if;
 select account_id into target_account from public.whatsmedi_providers where id=p_target;
 if target_account is null or target_account=p_account then raise exception 'Independent eligible provider required' using errcode='22023'; end if;
 if not exists(select 1 from public.whatsmedi_provider_activation_profiles ap where ap.account_id=target_account and ap.provider_id=p_target and ap.lifecycle_state='pending_review' and not exists(select 1 from public.whatsmedi_provider_credentials c where c.account_id=target_account and c.provider_id=p_target and c.review_status is distinct from 'approved')) then raise exception 'Target provider verification required' using errcode='42501'; end if;
 if exists(select 1 from public.whatsmedi_care_circle_memberships where care_circle_id=p_circle and member_provider_id=p_target and left_at is null) then raise exception 'Provider is already a member' using errcode='23505'; end if;
 insert into public.whatsmedi_care_circle_invitations(care_circle_id,invited_account_id,invited_provider_id,invited_by) values(p_circle,target_account,p_target,p_actor) returning id into invite;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,gen_random_uuid()::text,'carecircle.invited',jsonb_build_object('actorId',p_actor,'careCircleId',p_circle,'targetProviderId',p_target,'invitationId',invite));
 return jsonb_build_object('invitationId',invite,'status','pending');
end $$;

create function public.whatsmedi_care_circle_decide(p_account uuid,p_actor uuid,p_invitation uuid,p_decision text,p_reason text default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare invitation public.whatsmedi_care_circle_invitations%rowtype;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,true);
 select * into invitation from public.whatsmedi_care_circle_invitations where id=p_invitation and invited_account_id=p_account for update;
 if invitation.id is null or not exists(select 1 from public.whatsmedi_providers where id=invitation.invited_provider_id and account_id=p_account and user_id=p_actor) then raise exception 'Invitation access denied' using errcode='42501'; end if;
 if invitation.status <> 'pending' or p_decision not in ('accept','decline') then raise exception 'Pending invitation decision required' using errcode='22023'; end if;
 update public.whatsmedi_care_circle_invitations set status=case when p_decision='accept' then 'accepted' else 'declined' end,decided_at=now(),decision_reason=nullif(trim(p_reason),'') where id=invitation.id;
 if p_decision='accept' then insert into public.whatsmedi_care_circle_memberships(care_circle_id,member_account_id,member_provider_id,role) values(invitation.care_circle_id,p_account,invitation.invited_provider_id,'member') on conflict(care_circle_id,member_provider_id) do update set left_at=null,joined_at=now(),role='member'; end if;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,gen_random_uuid()::text,'carecircle.invitation.'||case when p_decision='accept' then 'accepted' else 'declined' end,jsonb_build_object('actorId',p_actor,'careCircleId',invitation.care_circle_id,'invitationId',invitation.id,'reason',nullif(trim(p_reason),'')));
 return jsonb_build_object('invitationId',invitation.id,'status',case when p_decision='accept' then 'accepted' else 'declined' end);
end $$;

create function public.whatsmedi_care_circle_remove_member(p_account uuid,p_actor uuid,p_circle uuid,p_member uuid,p_voluntary boolean default false)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare member_account uuid;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,true);
 if p_voluntary then
  if not exists(select 1 from public.whatsmedi_providers where id=p_member and account_id=p_account and user_id=p_actor) then raise exception 'Own provider required' using errcode='42501'; end if;
 else
  if not exists(select 1 from public.whatsmedi_care_circles where id=p_circle and owner_account_id=p_account and owner_provider_id in (select id from public.whatsmedi_providers where account_id=p_account and user_id=p_actor)) then raise exception 'CareCircle owner required' using errcode='42501'; end if;
 end if;
 if exists(select 1 from public.whatsmedi_care_circles where id=p_circle and owner_provider_id=p_member) then raise exception 'CareCircle owner cannot be removed' using errcode='22023'; end if;
 update public.whatsmedi_care_circle_memberships set left_at=now() where care_circle_id=p_circle and member_provider_id=p_member and left_at is null returning member_account_id into member_account;
 if member_account is null then raise exception 'Active membership required' using errcode='22023'; end if;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,gen_random_uuid()::text,case when p_voluntary then 'carecircle.membership.left' else 'carecircle.membership.revoked' end,jsonb_build_object('actorId',p_actor,'careCircleId',p_circle,'memberProviderId',p_member));
 return jsonb_build_object('careCircleId',p_circle,'memberProviderId',p_member,'status','left');
end $$;

revoke all on function public.whatsmedi_care_circle_create(uuid,uuid,text,text,jsonb) from public,anon,authenticated;
revoke all on function public.whatsmedi_care_circle_invite(uuid,uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.whatsmedi_care_circle_decide(uuid,uuid,uuid,text,text) from public,anon,authenticated;
revoke all on function public.whatsmedi_care_circle_remove_member(uuid,uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.whatsmedi_care_circle_create(uuid,uuid,text,text,jsonb) to service_role;
grant execute on function public.whatsmedi_care_circle_invite(uuid,uuid,uuid,uuid) to service_role;
grant execute on function public.whatsmedi_care_circle_decide(uuid,uuid,uuid,text,text) to service_role;
grant execute on function public.whatsmedi_care_circle_remove_member(uuid,uuid,uuid,uuid,boolean) to service_role;
commit;
