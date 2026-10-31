-- Fresh Supabase instances do not necessarily grant newly created tables to API roles.
-- Application tenant resolution needs these tables; existing RLS remains authoritative.
begin;
grant select on public.profiles, public.accounts to authenticated;
grant update on public.accounts to authenticated;

-- Server clients need explicit ACLs even though service_role bypasses RLS.
grant select, insert, update, delete on public.profiles, public.accounts to service_role;
grant select on public.whatsmedi_ai_audit, public.whatsmedi_health_events to service_role;
grant insert on public.whatsmedi_ai_audit to service_role;

-- Return an authorization denial before a foreign resource reaches FK validation.
create or replace function public.whatsmedi_operate(p_account uuid,p_actor uuid,p_key text,p_operation text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare result jsonb; existing_type text; begin
 perform public.whatsmedi_require_permission(p_account,p_actor,case
 when p_operation in ('provision','service') then 'settings:write'
 when p_operation in ('consent','revoke','transition') then 'clinical:write' else 'operations:write' end);
 if p_operation in ('service','entry','transition','communicate','communication_claim') and not exists(
  select 1 from public.whatsmedi_trial_entitlements e join public.whatsmedi_digital_clinics d on d.account_id=e.account_id
  where e.account_id=p_account and e.product='digital_clinic' and e.status='active' and e.ends_at>now() and d.crm_status='active' and d.caredesk_status='active'
 ) then raise exception 'Active Digital Clinic entitlement required' using errcode='42501'; end if;
 if p_operation='service' and not exists(
  select 1 from public.whatsmedi_providers p join public.whatsmedi_clinics c on c.account_id=p.account_id
  where p.account_id=p_account and p.id=(p_payload->>'providerId')::uuid and c.id=(p_payload->>'clinicId')::uuid
 ) then raise exception 'Service resource unavailable' using errcode='42501'; end if;
 if p_operation='provision' and not exists(select 1 from public.whatsmedi_provider_types where code=coalesce(p_payload->>'providerType','CLINIC')) then raise exception 'Unknown provider type' using errcode='22023'; end if;
 if p_operation='provision' then
  perform pg_advisory_xact_lock(hashtextextended('provider:'||p_account::text,0));
  select provider_type into existing_type from public.whatsmedi_organisations where account_id=p_account;
  if existing_type is not null and existing_type<>coalesce(p_payload->>'providerType','CLINIC') then raise exception 'Provider classification conflict' using errcode='23505'; end if;
 end if;
 result:=public.whatsmedi_operate_transaction(p_account,p_actor,p_key,p_operation,p_payload);
 if p_operation='provision' and existing_type is null then
  update public.whatsmedi_organisations set provider_type=coalesce(p_payload->>'providerType','CLINIC') where account_id=p_account;
 end if;
 return result;
end $$;
commit;
