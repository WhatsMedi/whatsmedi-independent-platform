-- REVIEW ONLY. Execute on disposable PostgreSQL, not hosted production.
-- Canonical provider activation remains authoritative; no public or commerce flags change.
begin;
create table public.whatsmedi_pharmacy_growth_settings (
  account_id uuid not null,
  provider_id uuid primary key,
  settings jsonb not null,
  updated_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now(),
  foreign key(account_id,provider_id) references public.whatsmedi_providers(account_id,id),
  check(jsonb_typeof(settings)='object')
);
create table public.whatsmedi_pharmacy_growth_receipts (
  account_id uuid not null,
  provider_id uuid not null,
  actor_id uuid not null references auth.users(id),
  command_key text not null check(length(command_key) between 1 and 180),
  settings jsonb not null,
  primary key(account_id,provider_id,actor_id,command_key),
  foreign key(account_id,provider_id) references public.whatsmedi_providers(account_id,id)
);
alter table public.whatsmedi_pharmacy_growth_settings enable row level security;
alter table public.whatsmedi_pharmacy_growth_receipts enable row level security;
revoke all on public.whatsmedi_pharmacy_growth_settings, public.whatsmedi_pharmacy_growth_receipts from public,anon,authenticated,service_role;
grant select,insert,update on public.whatsmedi_pharmacy_growth_settings to service_role;
grant select,insert on public.whatsmedi_pharmacy_growth_receipts to service_role;

create function public.whatsmedi_pharmacy_growth_settings_op(
 p_account uuid,p_actor uuid,p_provider uuid,p_key text,p_settings jsonb default null
) returns jsonb language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare
 prior jsonb;
 current_settings jsonb;
 services jsonb;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,true);
 -- Serialize writes with the existing activation record and recheck eligibility.
 perform 1 from public.whatsmedi_provider_activation_profiles a
 join public.whatsmedi_providers p on p.account_id=a.account_id and p.id=a.provider_id
 where a.account_id=p_account and a.provider_id=p_provider and p.user_id=p_actor
 and a.provider_type='PHARMACY' and a.verification_status='verified'
 and a.lifecycle_state='pending_review' and a.public_listing_enabled=false
 and a.regulated_services_enabled=false for update of a;
 if not found then raise exception 'Eligible owned pharmacy required' using errcode='42501'; end if;
 if p_settings is null then
  select settings into current_settings from public.whatsmedi_pharmacy_growth_settings
  where account_id=p_account and provider_id=p_provider;
  return jsonb_build_object('settings',current_settings);
 end if;
 if p_key is null or length(btrim(p_key))=0 or length(p_key)>180
 or jsonb_typeof(p_settings)<>'object'
 or not (p_settings ?& array['enabledServices','businessHours','profileSummary'])
 or (p_settings - array['enabledServices','businessHours','profileSummary']) <> '{}'::jsonb
 then raise exception 'Invalid settings command' using errcode='22023'; end if;
 services:=p_settings->'enabledServices';
 if jsonb_typeof(services)<>'array' then raise exception 'Invalid services' using errcode='22023'; end if;
 if jsonb_array_length(services)>3 or exists(select 1 from jsonb_array_elements(services) x(v)
 where v not in ('"local_presence"'::jsonb,'"customer_enquiries"'::jsonb,'"business_hours"'::jsonb))
 or (select count(distinct v) from jsonb_array_elements(services) x(v))<>jsonb_array_length(services)
 or jsonb_typeof(p_settings->'businessHours') not in ('string','null')
 or jsonb_typeof(p_settings->'profileSummary') not in ('string','null')
 or length(p_settings->>'businessHours')>120 or length(p_settings->>'profileSummary')>280
 then raise exception 'Invalid settings values' using errcode='22023'; end if;
 select settings into prior from public.whatsmedi_pharmacy_growth_receipts
 where account_id=p_account and provider_id=p_provider and actor_id=p_actor and command_key=p_key;
 if found then
  if prior<>p_settings then raise exception 'Idempotency conflict' using errcode='23505'; end if;
  return jsonb_build_object('settings',prior,'replayed',true);
 end if;
 insert into public.whatsmedi_pharmacy_growth_settings(account_id,provider_id,settings,updated_by)
 values(p_account,p_provider,p_settings,p_actor)
 on conflict(provider_id) do update set settings=excluded.settings,updated_by=excluded.updated_by,updated_at=now()
 where whatsmedi_pharmacy_growth_settings.account_id=p_account;
 if not found then raise exception 'Settings scope conflict' using errcode='42501'; end if;
 insert into public.whatsmedi_pharmacy_growth_receipts values(p_account,p_provider,p_actor,p_key,p_settings);
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
 values(p_account,p_key,'pharmacy.digital_growth.settings_saved',jsonb_build_object('actorId',p_actor,'providerId',p_provider));
 return jsonb_build_object('settings',p_settings,'replayed',false);
end $$;
revoke all on function public.whatsmedi_pharmacy_growth_settings_op(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.whatsmedi_pharmacy_growth_settings_op(uuid,uuid,uuid,text,jsonb) to service_role;
commit;
