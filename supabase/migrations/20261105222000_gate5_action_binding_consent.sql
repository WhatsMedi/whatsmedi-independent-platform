begin;

create or replace function public.claim_whatsmedi_action(p_request jsonb, p_fingerprint text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.whatsmedi_action_executions;
  consent_row public.whatsmedi_person_authorizations;
  inserted_id uuid;
  v_account_id uuid := (p_request->>'accountId')::uuid;
  v_person_id uuid := (p_request->>'personId')::uuid;
  v_actor_id uuid := (p_request->>'actorId')::uuid;
begin
  if p_request->>'actionId' is distinct from 'appointment.create'
     or p_request->>'userConfirmed' is distinct from 'true' then
    raise exception 'Action authorization denied';
  end if;

  select a.* into consent_row
  from public.whatsmedi_person_authorizations a
  where a.account_id=v_account_id and a.person_id=v_person_id
    and a.actor_type='patient' and a.purpose='appointment_booking'
    and a.relationship='self' and a.status='active'
    and a.granted_at <= now() and (a.expires_at is null or a.expires_at > now())
    and (a.actor_id=v_person_id::text or (a.actor_id=v_actor_id::text and exists (
      select 1 from public.whatsmedi_seeker_person_bindings b
      where b.account_id=v_account_id and b.person_id=v_person_id and b.user_id=v_actor_id
        and b.relationship='self' and b.status='active'
    ))) for share;
  if not found then raise exception 'Active appointment consent required'; end if;

  perform 1 from public.whatsmedi_person_accounts
  where account_id=v_account_id and person_id=v_person_id and status='active' for share;
  if not found then raise exception 'Active membership required'; end if;
  perform 1 from public.whatsmedi_contact_mappings
  where account_id=v_account_id and person_id=v_person_id
    and external_contact_id=p_request->>'contactId';
  if not found then raise exception 'Identity mapping required'; end if;

  insert into public.whatsmedi_action_executions
    (account_id,person_id,contact_id,actor_id,correlation_id,idempotency_key,fingerprint,request,consent)
  values (v_account_id,v_person_id,(p_request->>'contactId')::uuid,v_person_id,p_request->>'correlationId',
    p_request->>'idempotencyKey',p_fingerprint,p_request,to_jsonb(consent_row))
  on conflict(account_id,idempotency_key) do nothing returning id into inserted_id;
  select * into r from public.whatsmedi_action_executions
  where account_id=v_account_id and idempotency_key=p_request->>'idempotencyKey';
  if r.fingerprint <> p_fingerprint then return jsonb_build_object('state','conflict','id',r.id); end if;
  if inserted_id is not null then
    insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
    values(r.account_id,r.correlation_id,'healthcare.action.claimed',jsonb_build_object(
      'executionId',r.id,'personId',r.person_id,'actorId',p_request->>'actorId','contactId',r.contact_id,
      'idempotencyKey',r.idempotency_key,'consent',r.consent,'claimedAt',now()));
    return jsonb_build_object('state','claimed','id',r.id);
  end if;
  if r.status='completed' then return jsonb_build_object('state','replay','id',r.id,'result',r.result); end if;
  return jsonb_build_object('state','in_progress','id',r.id);
end $$;

create or replace function public.create_whatsmedi_action_appointment(p_execution_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.whatsmedi_action_executions; a public.whatsmedi_appointments;
begin
  select * into strict r from public.whatsmedi_action_executions where id=p_execution_id for update;
  if r.status <> 'executing' then raise exception 'Action is not executing'; end if;
  perform 1 from public.whatsmedi_person_authorizations pa
  where pa.account_id=r.account_id and pa.person_id=r.person_id
    and pa.actor_type='patient' and pa.purpose='appointment_booking' and pa.relationship='self'
    and pa.status='active' and pa.granted_at <= now() and (pa.expires_at is null or pa.expires_at > now())
    and (pa.actor_id=r.actor_id::text or exists (
      select 1 from public.whatsmedi_seeker_person_bindings b
      where b.account_id=r.account_id and b.person_id=r.person_id and b.user_id=(r.request->>'actorId')::uuid
        and b.relationship='self' and b.status='active'
    )) for share;
  if not found then raise exception 'Consent revoked before provider execution'; end if;
  perform 1 from public.whatsmedi_person_accounts where account_id=r.account_id and person_id=r.person_id and status='active' for share;
  if not found then raise exception 'Membership revoked before provider execution'; end if;
  insert into public.whatsmedi_appointments
    (id,account_id,contact_id,person_id,provider_id,appointment_type,status,scheduled_at,metadata)
  values(r.id,r.account_id,r.contact_id,r.person_id,(r.request->'input'->>'providerId')::uuid,
    r.request->'input'->>'appointmentType','scheduled',(r.request->'input'->>'scheduledAt')::timestamptz,
    jsonb_build_object('source','medcaregpt','executionId',r.id,'providerStatus','pending'))
  on conflict(id) do nothing;
  select * into strict a from public.whatsmedi_appointments where id=r.id;
  return jsonb_build_object('appointmentId',a.id,'providerId',a.provider_id,'personId',a.person_id,'status','pending');
end $$;

revoke all on function public.claim_whatsmedi_action(jsonb,text) from public,anon,authenticated;
grant execute on function public.claim_whatsmedi_action(jsonb,text) to service_role;
revoke all on function public.create_whatsmedi_action_appointment(uuid) from public,anon,authenticated;
grant execute on function public.create_whatsmedi_action_appointment(uuid) to service_role;
commit;
