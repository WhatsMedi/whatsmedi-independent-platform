-- Canonical local/hosted-safe atomic service-area mutation boundary.
begin;

create or replace function public.whatsmedi_provider_service_area_update(
  p_account uuid,p_actor uuid,p_service_area uuid,p_provider uuid,p_radius_km numeric,p_idempotency_key text
) returns jsonb
language plpgsql security definer set search_path=public,pg_catalog
as $$
declare current_row public.whatsmedi_provider_service_areas%rowtype; updated_row public.whatsmedi_provider_service_areas%rowtype; event_id uuid;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
  perform public.whatsmedi_require_operator(p_account,p_actor);
  if p_radius_km <= 0 or p_radius_km > 500 or nullif(trim(p_idempotency_key),'') is null then raise exception 'Invalid radius mutation' using errcode='22023'; end if;
  select * into current_row from public.whatsmedi_provider_service_areas where id=p_service_area and account_id=p_account and provider_id=p_provider and active for update;
  if current_row.id is null then raise exception 'Service area not found or unauthorized' using errcode='42501'; end if;
  select id into event_id from public.whatsmedi_domain_outbox where tenant_id=p_account and aggregate_id=p_service_area and event_type='provider_service_area_changed' and idempotency_key=p_idempotency_key;
  if event_id is not null then return jsonb_build_object('serviceAreaId',current_row.id,'radiusKm',current_row.radius_km,'version',current_row.version,'eventId',event_id,'replayed',true); end if;
  update public.whatsmedi_provider_service_areas set radius_km=p_radius_km,version=version+1,updated_at=now() where id=current_row.id returning * into updated_row;
  insert into public.whatsmedi_domain_outbox(tenant_id,aggregate_type,aggregate_id,event_type,idempotency_key,payload_json)
  values(p_account,'PROVIDER_SERVICE_AREA',p_service_area,'provider_service_area_changed',p_idempotency_key,jsonb_build_object('providerId',p_provider,'serviceAreaId',p_service_area,'serviceCategory',updated_row.service_category,'previousRadiusKm',current_row.radius_km,'newRadiusKm',updated_row.radius_km,'previousVersion',current_row.version,'newVersion',updated_row.version)) returning id into event_id;
  return jsonb_build_object('serviceAreaId',updated_row.id,'radiusKm',updated_row.radius_km,'version',updated_row.version,'eventId',event_id,'replayed',false);
end;
$$;

revoke all on function public.whatsmedi_provider_service_area_update(uuid,uuid,uuid,uuid,numeric,text) from public,anon,authenticated;
grant execute on function public.whatsmedi_provider_service_area_update(uuid,uuid,uuid,uuid,numeric,text) to service_role;
commit;
