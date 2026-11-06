begin;

create or replace function public.whatsmedi_domain_outbox_commit_rematch(
  p_event_id uuid,
  p_worker_id text,
  p_intent_id uuid,
  p_provider_id uuid,
  p_service_id uuid
)
returns public.whatsmedi_domain_outbox
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  e public.whatsmedi_domain_outbox;
  i public.whatsmedi_healthcare_intents;
begin
  select * into e from public.whatsmedi_domain_outbox where id = p_event_id for update;
  if e.id is null then raise exception 'Outbox event not found' using errcode='P0002'; end if;
  if e.status = 'COMPLETED' then return e; end if;
  if e.status <> 'PROCESSING' or e.lease_owner is distinct from p_worker_id or e.lease_expires_at <= now() then
    raise exception 'Outbox lease invalid' using errcode='42501';
  end if;
  select * into i from public.whatsmedi_healthcare_intents where id = p_intent_id for update;
  if i.id is null or i.account_id <> e.tenant_id then raise exception 'Intent tenant mismatch' using errcode='42501'; end if;
  if i.journey_status = 'MATCHED' and i.matched_provider_id = p_provider_id and i.matched_service_id = p_service_id and i.causation_event_id = p_event_id then
    update public.whatsmedi_domain_outbox set status='COMPLETED',processed_at=coalesce(processed_at,now()),lease_owner=null,lease_expires_at=null,last_error=null,updated_at=now() where id=p_event_id returning * into e;
    return e;
  end if;
  if i.journey_status <> 'UNSERVED' then raise exception 'Intent not eligible for rematch' using errcode='42501'; end if;
  if not exists (select 1 from public.whatsmedi_services s where s.id=p_service_id and s.provider_id=p_provider_id and s.account_id=e.tenant_id and s.active=true) then raise exception 'Service/provider mismatch' using errcode='42501'; end if;
  update public.whatsmedi_healthcare_intents set journey_status='MATCHED',matched_provider_id=p_provider_id,matched_service_id=p_service_id,match_reason='SERVICEABLE_AFTER_COVERAGE_CHANGE',causation_event_id=p_event_id,rematch_reason='SERVICEABLE_AFTER_COVERAGE_CHANGE',rematch_event_id=p_event_id,version=version+1,updated_at=now() where id=p_intent_id;
  update public.whatsmedi_domain_outbox set status='COMPLETED',processed_at=now(),lease_owner=null,lease_expires_at=null,last_error=null,updated_at=now() where id=p_event_id returning * into e;
  return e;
end;
$$;

create or replace function public.whatsmedi_domain_outbox_fail(p_event_id uuid,p_worker_id text,p_error text)
returns public.whatsmedi_domain_outbox
language plpgsql security definer set search_path=public,pg_catalog
as $$
declare e public.whatsmedi_domain_outbox;
begin
  update public.whatsmedi_domain_outbox set status='FAILED',last_error=left(coalesce(p_error,'unknown failure'),2000),available_at=now(),lease_owner=null,lease_expires_at=null,updated_at=now() where id=p_event_id and status='PROCESSING' and lease_owner=p_worker_id and lease_expires_at>now() returning * into e;
  if e.id is null then raise exception 'Outbox lease invalid' using errcode='42501'; end if;
  return e;
end;
$$;

revoke all on function public.whatsmedi_domain_outbox_commit_rematch(uuid,text,uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.whatsmedi_domain_outbox_fail(uuid,text,text) from public,anon,authenticated;
grant execute on function public.whatsmedi_domain_outbox_commit_rematch(uuid,text,uuid,uuid,uuid) to service_role;
grant execute on function public.whatsmedi_domain_outbox_fail(uuid,text,text) to service_role;
commit;
