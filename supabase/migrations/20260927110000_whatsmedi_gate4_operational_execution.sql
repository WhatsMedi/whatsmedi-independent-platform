-- Gate 4 local proposal. Requires explicit hosted execution authorization.
-- Reuses canonical action executions, appointments, CRM tasks, follow-ups and events.
begin;
create function public.whatsmedi_gate4_context(p_account uuid,p_person uuid,p_contact uuid,p_provider uuid,p_service uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare service public.whatsmedi_services;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Trusted service boundary required' using errcode='42501'; end if;
 perform 1 from public.whatsmedi_person_accounts where account_id=p_account and person_id=p_person and status='active' for share;
 if not found then raise exception 'Active subject membership required' using errcode='42501'; end if;
 perform 1 from public.whatsmedi_wacrm_contact_mappings m join public.whatsmedi_whatsapp_identities w on w.id=m.whatsapp_identity_id and w.account_id=m.account_id and w.person_id=m.person_id where m.account_id=p_account and m.person_id=p_person and m.wacrm_contact_id=p_contact and w.status='active' for share of m,w;
 if not found then raise exception 'Canonical identity required' using errcode='42501'; end if;
 perform 1 from public.whatsmedi_person_authorizations where account_id=p_account and person_id=p_person and actor_type='patient' and actor_id=p_person::text and relationship='self' and purpose='appointment_booking' and status='active' and granted_at<=now() and (expires_at is null or expires_at>now()) for share;
 if not found then raise exception 'Current appointment consent required' using errcode='42501'; end if;
 select s.* into service from public.whatsmedi_services s
 join public.whatsmedi_providers p on p.id=s.provider_id and p.account_id=s.account_id and p.active
 join public.whatsmedi_provider_clinics pc on pc.provider_id=p.id and pc.clinic_id=s.clinic_id and pc.account_id=s.account_id
 join public.whatsmedi_digital_clinics d on d.clinic_id=s.clinic_id and d.account_id=s.account_id
 where s.account_id=p_account and s.id=p_service and s.provider_id=p_provider and s.active and p.mobile_verified_at is not null and d.crm_status='active' and d.caredesk_status='active'
 for share of s,p,pc,d;
 if service.id is null then raise exception 'Eligible account provider/service required' using errcode='42501'; end if;
 return jsonb_build_object('accountId',p_account,'personId',p_person,'actorId',p_person,'consentPurpose','appointment_booking','providerId',p_provider,'serviceId',service.id,'serviceName',service.name,'providerBoundary','local_crm_request_pending_confirmation','journeys',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'state',state) order by id),'[]'::jsonb) from public.whatsmedi_journeys where account_id=p_account and person_id=p_person));
end $$;

create function public.create_whatsmedi_gate4_appointment(p_execution_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare r public.whatsmedi_action_executions; context jsonb; result jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Trusted service boundary required' using errcode='42501'; end if;
 select * into strict r from public.whatsmedi_action_executions where id=p_execution_id for update;
 if r.status<>'executing' or r.request->'input'->>'workflow' is distinct from 'gate4' then raise exception 'Active canonical Gate 4 claim required' using errcode='42501'; end if;
 context:=public.whatsmedi_gate4_context(r.account_id,r.person_id,r.contact_id,(r.request->'input'->>'providerId')::uuid,(r.request->'input'->>'serviceId')::uuid);
 result:=public.create_whatsmedi_action_appointment(r.id);
 update public.whatsmedi_appointments set metadata=metadata||jsonb_build_object('bookingState','pending','serviceId',r.request->'input'->>'serviceId') where id=r.id and account_id=r.account_id;
 return result;
end $$;

create function public.finish_whatsmedi_gate4_action(p_execution_id uuid,p_result jsonb,p_trace jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare r public.whatsmedi_action_executions; a public.whatsmedi_appointments; finished jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Trusted service boundary required' using errcode='42501'; end if;
 select * into strict r from public.whatsmedi_action_executions where id=p_execution_id for update;
 if r.request->'input'->>'workflow' is distinct from 'gate4' then raise exception 'Canonical Gate 4 claim required' using errcode='42501'; end if;
 if r.status='completed' then return r.result; end if;
 if p_result->>'status' is null or p_result->>'status' not in ('completed','failed','rejected','requires_human','requires_confirmation') then raise exception 'Invalid terminal status' using errcode='22023'; end if;
 if p_result->>'correlationId' is distinct from r.correlation_id or p_result->>'idempotencyKey' is distinct from r.idempotency_key then raise exception 'Result trace attribution mismatch' using errcode='42501'; end if;
 if p_result->>'status'='completed' then
  select * into a from public.whatsmedi_appointments where id=r.id and account_id=r.account_id and person_id=r.person_id and contact_id=r.contact_id and provider_id=(r.request->'input'->>'providerId')::uuid and metadata->>'executionId'=r.id::text and metadata->>'providerStatus'='pending';
  if a.id is null or p_result->'data'->>'appointmentId' is distinct from a.id::text or p_result->'data'->>'personId' is distinct from r.person_id::text or p_result->'data'->>'providerId' is distinct from a.provider_id::text or p_result->'data'->>'status' is distinct from 'pending' then raise exception 'Authoritative CRM request required; provider confirmation not established' using errcode='42501'; end if;
 end if;
 finished:=public.finish_whatsmedi_action(r.id,p_result,p_trace);
 if p_result->>'status'='completed' then
  insert into public.whatsmedi_crm_actions(id,account_id,contact_id,action_type,title,status,due_at,metadata)
  values(r.id,r.account_id,r.contact_id,'provider_confirmation','Verify pending provider appointment request','open',a.scheduled_at,jsonb_build_object('gate','4','executionId',r.id,'actorId',r.actor_id,'agentId','appointment','personId',r.person_id,'serviceId',r.request->'input'->>'serviceId','correlationId',r.correlation_id));
 end if;
 insert into public.whatsmedi_health_events(id,account_id,person_id,event_type,title,metadata,source,source_reference,verification_status,occurred_at,recorded_by)
 values(r.id,r.account_id,r.person_id,'operational_action_result',case when p_result->>'status'='completed' then 'Appointment request recorded; provider confirmation pending' else 'Appointment request did not complete' end,jsonb_build_object('gate','4','executionId',r.id,'actorId',r.actor_id,'agentId','appointment','actionId',r.request->>'actionId','status',p_result->>'status','providerStatus',p_result->'data'->>'status','providerId',r.request->'input'->>'providerId','serviceId',r.request->'input'->>'serviceId','correlationId',r.correlation_id),'system_recorded',r.id::text,'verified',now(),r.actor_id);
 return finished;
end $$;

create function public.whatsmedi_gate4_history_guard()
returns trigger language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
 if (tg_table_name='whatsmedi_action_executions' and to_jsonb(old)->'request'->'input'->>'workflow'='gate4' and to_jsonb(old)->>'status'='completed') or (tg_table_name='whatsmedi_health_events' and to_jsonb(old)->'metadata'->>'gate'='4') then raise exception 'Gate 4 terminal history is immutable' using errcode='55000'; end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
create trigger whatsmedi_gate4_execution_history before update or delete on public.whatsmedi_action_executions for each row execute function public.whatsmedi_gate4_history_guard();
create trigger whatsmedi_gate4_event_history before update or delete on public.whatsmedi_health_events for each row execute function public.whatsmedi_gate4_history_guard();
revoke all on function public.whatsmedi_gate4_context(uuid,uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function public.create_whatsmedi_gate4_appointment(uuid) from public,anon,authenticated,service_role;
revoke all on function public.finish_whatsmedi_gate4_action(uuid,jsonb,jsonb) from public,anon,authenticated,service_role;
revoke all on function public.whatsmedi_gate4_history_guard() from public,anon,authenticated,service_role;
grant execute on function public.whatsmedi_gate4_context(uuid,uuid,uuid,uuid,uuid) to service_role;
grant execute on function public.create_whatsmedi_gate4_appointment(uuid) to service_role;
grant execute on function public.finish_whatsmedi_gate4_action(uuid,jsonb,jsonb) to service_role;
commit;
