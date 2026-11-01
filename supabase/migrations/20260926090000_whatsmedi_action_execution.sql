-- Gate 1: durable action orchestration. Reuses WhatsMedi-owned person authorizations,
-- appointments, follow-ups and the existing AI execution audit infrastructure.
-- No existing rows are changed. Only server service-role callers may execute.
create table public.whatsmedi_action_executions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  person_id uuid not null,
  contact_id uuid not null references public.contacts(id),
  actor_id uuid not null references auth.users(id),
  correlation_id text not null,
  idempotency_key text not null check (length(idempotency_key) > 0),
  fingerprint text not null,
  request jsonb not null,
  consent jsonb not null,
  status text not null default 'executing' check (status in ('executing','completed')),
  result jsonb,
  follow_up_id uuid,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key (account_id, person_id)
    references public.whatsmedi_person_accounts(account_id, person_id),
  unique(account_id, idempotency_key)
);
alter table public.whatsmedi_action_executions enable row level security;
revoke all on public.whatsmedi_action_executions from anon, authenticated;
grant select, insert, update on public.whatsmedi_action_executions to service_role;

create function public.claim_whatsmedi_action(p_request jsonb, p_fingerprint text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.whatsmedi_action_executions;
  consent_row public.whatsmedi_person_authorizations;
  inserted_id uuid;
begin
  if p_request->>'actionId' is distinct from 'appointment.create' or
     p_request->>'actorId' is distinct from p_request->>'personId' or
     (p_request->>'userConfirmed')::boolean is distinct from true then
    raise exception 'Action authorization denied';
  end if;
  -- Lock the grant against concurrent revocation for the duration of claim.
  select * into consent_row from public.whatsmedi_person_authorizations
    where account_id=(p_request->>'accountId')::uuid
      and person_id=(p_request->>'personId')::uuid
      and actor_type='patient' and actor_id=p_request->>'actorId'
      and purpose='appointment_booking' and relationship='self'
      and status='active' and granted_at <= now() and (expires_at is null or expires_at > now())
    for share;
  if not found then raise exception 'Active appointment consent required'; end if;
  perform 1 from public.whatsmedi_person_accounts
    where account_id=(p_request->>'accountId')::uuid and person_id=(p_request->>'personId')::uuid
      and status='active' for share;
  if not found then raise exception 'Active membership required'; end if;
  perform 1 from public.whatsmedi_contact_mappings
    where account_id=(p_request->>'accountId')::uuid and person_id=(p_request->>'personId')::uuid
      and external_contact_id=p_request->>'contactId';
  if not found then raise exception 'Identity mapping required'; end if;

  insert into public.whatsmedi_action_executions
    (account_id,person_id,contact_id,actor_id,correlation_id,idempotency_key,fingerprint,request,consent)
    values ((p_request->>'accountId')::uuid,(p_request->>'personId')::uuid,
      (p_request->>'contactId')::uuid,(p_request->>'actorId')::uuid,p_request->>'correlationId',
      p_request->>'idempotencyKey',p_fingerprint,p_request,to_jsonb(consent_row))
    on conflict(account_id,idempotency_key) do nothing returning id into inserted_id;
  select * into r from public.whatsmedi_action_executions
    where account_id=(p_request->>'accountId')::uuid and idempotency_key=p_request->>'idempotencyKey';
  if r.fingerprint <> p_fingerprint then return jsonb_build_object('state','conflict','id',r.id); end if;
  if inserted_id is not null then
    insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
      values(r.account_id,r.correlation_id,'healthcare.action.claimed',
        jsonb_build_object('executionId',r.id,'personId',r.person_id,'actorId',r.actor_id,
          'contactId',r.contact_id,'idempotencyKey',r.idempotency_key,'consent',r.consent,'claimedAt',now()));
    return jsonb_build_object('state','claimed','id',r.id);
  end if;
  if r.status='completed' then return jsonb_build_object('state','replay','id',r.id,'result',r.result); end if;
  -- Never retry an ambiguous provider write. A crash leaves a durable claim for
  -- reconciliation instead of creating another healthcare write.
  return jsonb_build_object('state','in_progress','id',r.id);
end $$;

create function public.create_whatsmedi_action_appointment(p_execution_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.whatsmedi_action_executions; a public.whatsmedi_appointments;
begin
  select * into strict r from public.whatsmedi_action_executions where id=p_execution_id for update;
  if r.status <> 'executing' then raise exception 'Action is not executing'; end if;
  perform 1 from public.whatsmedi_person_authorizations
    where account_id=r.account_id and person_id=r.person_id and actor_id=r.actor_id::text
      and actor_type='patient' and purpose='appointment_booking' and relationship='self'
      and status='active' and granted_at <= now() and (expires_at is null or expires_at > now()) for share;
  if not found then raise exception 'Consent revoked before provider execution'; end if;
  perform 1 from public.whatsmedi_person_accounts where account_id=r.account_id
    and person_id=r.person_id and status='active' for share;
  if not found then raise exception 'Membership revoked before provider execution'; end if;
  perform 1 from public.whatsmedi_whatsapp_identities i
    join public.whatsmedi_contact_mappings m on m.whatsapp_identity_id=i.id
    where m.account_id=r.account_id and m.person_id=r.person_id and m.external_contact_id=r.contact_id::text
      and i.status='active' for share of i,m;
  if not found then raise exception 'Identity revoked before provider execution'; end if;
  -- Stable action UUID is also the local request UUID: retries cannot duplicate it.
  insert into public.whatsmedi_appointments
    (id,account_id,contact_id,person_id,provider_id,appointment_type,status,scheduled_at,metadata)
    values(r.id,r.account_id,r.contact_id,r.person_id,(r.request->'input'->>'providerId')::uuid,
      r.request->'input'->>'appointmentType','scheduled',(r.request->'input'->>'scheduledAt')::timestamptz,
      jsonb_build_object('source','medcaregpt','executionId',r.id,'providerStatus','pending'))
    on conflict(id) do nothing;
  select * into strict a from public.whatsmedi_appointments where id=r.id;
  return jsonb_build_object('appointmentId',a.id,'providerId',a.provider_id,'personId',a.person_id,'status','pending');
end $$;

create function public.finish_whatsmedi_action(p_execution_id uuid, p_result jsonb, p_trace jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.whatsmedi_action_executions; final_result jsonb; follow_id uuid; provider_status text;
begin
  select * into strict r from public.whatsmedi_action_executions where id=p_execution_id for update;
  if r.status='completed' then return r.result; end if;
  if p_result->>'actionId' is distinct from 'appointment.create' or
     p_result->'audit'->>'accountId' is distinct from r.account_id::text or
     p_result->'audit'->>'personId' is distinct from r.person_id::text then raise exception 'Result attribution mismatch'; end if;
  provider_status := p_result->'data'->>'status';
  if p_result->>'status'='completed' and provider_status in ('pending','confirmed','accepted') then
    follow_id := r.id;
    insert into public.whatsmedi_follow_ups
      (id,account_id,contact_id,person_id,appointment_id,follow_up_type,scheduled_at,metadata)
      values(follow_id,r.account_id,r.contact_id,r.person_id,
        (select id from public.whatsmedi_appointments where id=r.id),
        case when provider_status='pending' then 'provider_confirmation' else 'appointment_follow_up' end,
        (r.request->'input'->>'scheduledAt')::timestamptz,
        jsonb_build_object('executionId',r.id,'providerResult',p_result->'data'))
      on conflict(id) do nothing;
  end if;
  final_result := p_result || jsonb_build_object('executionId',r.id,'followUpId',follow_id);
  update public.whatsmedi_action_executions set status='completed', result=final_result,
    follow_up_id=follow_id, completed_at=now() where id=r.id;
  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
    values(r.account_id,r.correlation_id,'healthcare.action.finished',
      jsonb_build_object('executionId',r.id,'personId',r.person_id,'actorId',r.actor_id,
        'contactId',r.contact_id,'idempotencyKey',r.idempotency_key,'consent',r.consent,
        'trace',p_trace || jsonb_build_array(
          jsonb_build_object('stage','follow_up','id',follow_id,'at',now()),
          jsonb_build_object('stage','audit','at',now())),
        'result',final_result,'followUpId',follow_id,'completedAt',now()));
  return final_result;
end $$;

revoke all on function public.claim_whatsmedi_action(jsonb,text) from public, anon, authenticated;
revoke all on function public.create_whatsmedi_action_appointment(uuid) from public, anon, authenticated;
revoke all on function public.finish_whatsmedi_action(uuid,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.claim_whatsmedi_action(jsonb,text) to service_role;
grant execute on function public.create_whatsmedi_action_appointment(uuid) to service_role;
grant execute on function public.finish_whatsmedi_action(uuid,jsonb,jsonb) to service_role;
