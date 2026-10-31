begin;
create function public.whatsmedi_crm_transaction(p_account uuid,p_actor uuid,p_kind text,p_body jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare contact uuid:=coalesce(p_body->>'contactId',p_body->>'contact_id')::uuid;
 person uuid:=(p_body->>'personId')::uuid; appointment uuid:=(p_body->>'appointmentId')::uuid;
 followup uuid:=(p_body->>'followUpId')::uuid; task uuid:=(p_body->>'crmActionId')::uuid;
 result jsonb; action_result jsonb; metadata jsonb:=coalesce(p_body->'metadata','{}')||jsonb_build_object('actorId',p_actor,'source','staff_recorded','externalConfirmation',false);
begin
 perform public.whatsmedi_require_permission(p_account,p_actor,'operations:write');
 if p_kind='outcomes' then perform public.whatsmedi_require_permission(p_account,p_actor,'clinical:write'); end if;
 if not exists(select 1 from public.contacts c where c.account_id=p_account and c.id=contact) then raise exception 'Contact outside account' using errcode='42501'; end if;
 if person is not null and not exists(select 1 from public.whatsmedi_wacrm_contact_mappings where account_id=p_account and wacrm_contact_id=contact and person_id=person) then raise exception 'Person/contact mismatch' using errcode='42501'; end if;
 if person is null then select person_id into person from public.whatsmedi_wacrm_contact_mappings where account_id=p_account and wacrm_contact_id=contact; end if;
 if appointment is not null and not exists(select 1 from public.whatsmedi_appointments where account_id=p_account and contact_id=contact and id=appointment and journey_id is null) then raise exception 'Appointment outside legacy context' using errcode='42501'; end if;
 if followup is not null and not exists(select 1 from public.whatsmedi_follow_ups where account_id=p_account and contact_id=contact and id=followup and journey_id is null) then raise exception 'Follow-up outside legacy context' using errcode='42501'; end if;
 if task is not null and not exists(select 1 from public.whatsmedi_crm_actions where account_id=p_account and contact_id=contact and id=task and journey_id is null) then raise exception 'Task outside legacy context' using errcode='42501'; end if;
 if p_body ? 'journeyId' then raise exception 'Use governed journey transitions' using errcode='22023'; end if;
 if person is not null then perform public.whatsmedi_require_consent(p_account,person,p_actor,case when p_kind='appointments' then 'appointment_booking' when p_kind='follow-ups' then 'follow_up' else 'care_coordination' end); end if;
 if p_kind='actions' then
  insert into public.whatsmedi_crm_actions(account_id,contact_id,action_type,title,due_at,metadata,owner_user_id)
   values(p_account,contact,p_body->>'action_type',p_body->>'title',(p_body->>'due_at')::timestamptz,metadata,p_actor) returning to_jsonb(whatsmedi_crm_actions.*) into result;
 elsif p_kind='appointments' then
  if p_body->>'providerId' is not null and not exists(select 1 from public.whatsmedi_providers where account_id=p_account and id=(p_body->>'providerId')::uuid and active) then raise exception 'Provider outside account' using errcode='42501'; end if;
  insert into public.whatsmedi_appointments(account_id,contact_id,person_id,provider_id,appointment_type,scheduled_at,notes,metadata)
   values(p_account,contact,person,(p_body->>'providerId')::uuid,p_body->>'appointmentType',(p_body->>'scheduledAt')::timestamptz,p_body->>'notes',metadata||jsonb_build_object('bookingState','pending')) returning to_jsonb(whatsmedi_appointments.*) into result;
 elsif p_kind='follow-ups' then
  insert into public.whatsmedi_follow_ups(account_id,contact_id,person_id,crm_action_id,appointment_id,follow_up_type,scheduled_at,notes,metadata,owner_user_id)
   values(p_account,contact,person,task,appointment,p_body->>'followUpType',(p_body->>'scheduledAt')::timestamptz,p_body->>'notes',metadata,p_actor) returning to_jsonb(whatsmedi_follow_ups.*) into result;
 elsif p_kind='outcomes' then
  insert into public.whatsmedi_outcomes(account_id,contact_id,person_id,appointment_id,follow_up_id,outcome_type,result,metadata)
   values(p_account,contact,person,appointment,followup,p_body->>'outcomeType',p_body->>'result',metadata) returning to_jsonb(whatsmedi_outcomes.*) into result;
  if task is not null then
   update public.whatsmedi_crm_actions set status='completed',completed_at=now(),updated_at=now(),metadata=whatsmedi_crm_actions.metadata||jsonb_build_object('outcomeId',result->>'id') where account_id=p_account and id=task returning to_jsonb(whatsmedi_crm_actions.*) into action_result;
  end if;
 else raise exception 'Unknown transaction' using errcode='22023'; end if;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,result->>'id','gate2.crm.'||p_kind,jsonb_build_object('actorId',p_actor,'resourceId',result->>'id','source','staff_recorded'));
 return jsonb_build_object('data',result,'crmAction',action_result);
end $$;
revoke all on function public.whatsmedi_crm_transaction(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.whatsmedi_crm_transaction(uuid,uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
