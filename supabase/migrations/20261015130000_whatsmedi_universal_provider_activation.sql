-- Additive provider-activation state. It never grants listing, commerce, or clinical authority.
begin;

insert into public.whatsmedi_provider_types(code,label) values
 ('IMAGING_CENTRE','Imaging centre'),('DENTIST','Dentist'),('PHYSIOTHERAPIST','Physiotherapist'),
 ('HOMECARE_AGENCY','Homecare agency'),('NURSING_PROVIDER','Nursing provider'),
 ('MENTAL_HEALTH_PROFESSIONAL','Mental-health professional'),('AMBULANCE_SERVICE','Ambulance service')
on conflict (code) do nothing;

create table public.whatsmedi_provider_activation_profiles (
 account_id uuid primary key references public.accounts(id),
 provider_id uuid not null unique,
 provider_type text not null references public.whatsmedi_provider_types(code),
 private_presence_path text not null unique check(private_presence_path ~ '^/provider/[0-9a-f-]{36}$'),
 lifecycle_state text not null check(lifecycle_state in ('pending_credentials','pending_review','paused')),
 public_listing_enabled boolean not null default false check(public_listing_enabled=false),
 regulated_services_enabled boolean not null default false check(regulated_services_enabled=false),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(account_id,provider_id) references public.whatsmedi_providers(account_id,id)
);
create table public.whatsmedi_provider_credentials (
 id uuid primary key default gen_random_uuid(), account_id uuid not null references public.accounts(id),
 provider_id uuid not null, credential_type text not null, private_reference text not null check(length(trim(private_reference))>0),
 status text not null default 'pending_review' check(status in ('pending_review','verified','rejected')),
 submitted_at timestamptz not null default now(), verified_at timestamptz, verified_by uuid references auth.users(id),
 unique(provider_id,credential_type),
 foreign key(account_id,provider_id) references public.whatsmedi_providers(account_id,id)
);
do $$ declare t text; begin
 foreach t in array array['provider_activation_profiles','provider_credentials'] loop
  execute format('alter table public.whatsmedi_%I enable row level security',t);
  execute format('revoke all on public.whatsmedi_%I from anon,authenticated',t);
  execute format('grant all on public.whatsmedi_%I to service_role',t);
 end loop;
end $$;
create function public.whatsmedi_provider_activation(p_account uuid,p_actor uuid,p_provider uuid,p_type text,p_credentials jsonb,p_paused boolean default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare path text; state text; credential jsonb;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,true);
 if not exists(select 1 from public.whatsmedi_providers where id=p_provider and account_id=p_account and user_id=p_actor) then raise exception 'Owned provider required' using errcode='42501'; end if;
 if p_paused is null and not exists(select 1 from public.whatsmedi_organisations where account_id=p_account and provider_type=p_type) then raise exception 'Provider type mismatch' using errcode='42501'; end if;
 path:='/provider/'||p_provider::text;
 if p_paused is not null then
  update public.whatsmedi_provider_activation_profiles set lifecycle_state=case when p_paused then 'paused' else 'pending_review' end,updated_at=now() where account_id=p_account and provider_id=p_provider returning lifecycle_state into state;
  if state is null then raise exception 'Activation profile required' using errcode='22023'; end if;
 else
  insert into public.whatsmedi_provider_activation_profiles(account_id,provider_id,provider_type,private_presence_path,lifecycle_state)
  values(p_account,p_provider,p_type,path,'pending_review')
  on conflict(provider_id) do update set updated_at=now() returning lifecycle_state into state;
  for credential in select value from jsonb_array_elements(p_credentials) loop
   insert into public.whatsmedi_provider_credentials(account_id,provider_id,credential_type,private_reference)
   values(p_account,p_provider,credential->>'type',credential->>'reference')
   on conflict(provider_id,credential_type) do update set private_reference=excluded.private_reference,status='pending_review',submitted_at=now(),verified_at=null,verified_by=null;
  end loop;
 end if;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
 values(p_account,gen_random_uuid()::text,case when p_paused=true then 'provider.activation.paused' when p_paused=false then 'provider.activation.resumed' else 'provider.activation.created' end,jsonb_build_object('actorId',p_actor,'providerId',p_provider,'providerType',p_type,'privatePresence',path,'lifecycleState',state,'publicListingEnabled',false,'regulatedServicesEnabled',false));
 return jsonb_build_object('providerId',p_provider,'privatePresencePath',path,'lifecycleState',state,'publicListingEnabled',false,'regulatedServicesEnabled',false);
end $$;
revoke all on function public.whatsmedi_provider_activation(uuid,uuid,uuid,text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.whatsmedi_provider_activation(uuid,uuid,uuid,text,jsonb,boolean) to service_role;
commit;
