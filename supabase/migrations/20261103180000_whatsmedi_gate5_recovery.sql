-- Local-only Gate 5 reconciliation for a committed provider request whose
-- response/final status projection was lost.  It derives every completion
-- field from durable rows; no retry payload is accepted.
begin;

create function public.reconcile_whatsmedi_gate5_action(p_execution_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  execution public.whatsmedi_action_executions;
  request public.whatsmedi_provider_requests;
  appointment public.whatsmedi_appointments;
  recovered jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode = '42501';
  end if;

  select * into strict execution
    from public.whatsmedi_action_executions
   where id = p_execution_id
   for update;
  if execution.request->'input'->>'workflow' is distinct from 'gate5' then
    raise exception 'Gate 5 claim required' using errcode = '42501';
  end if;
  if execution.status = 'completed' then
    return execution.result;
  end if;
  if execution.status is distinct from 'executing' then
    raise exception 'Executing Gate 5 claim required' using errcode = '42501';
  end if;

  select * into strict request
    from public.whatsmedi_provider_requests
   where id = execution.id
     and account_id = execution.account_id
     and person_id = execution.person_id
     and state = 'reserved'
   for share;
  select * into strict appointment
    from public.whatsmedi_appointments
   where id = execution.id
     and account_id = execution.account_id
     and person_id = execution.person_id
     and provider_id = request.provider_id
     and metadata->>'executionId' = execution.id::text
     and metadata->>'gate' = '5'
     and metadata->>'bookingState' = 'reserved'
   for share;

  recovered := jsonb_build_object(
    'actionId', execution.request->>'actionId',
    'status', 'completed',
    'message', 'Provider request submitted and awaiting provider response.',
    'correlationId', execution.correlation_id,
    'idempotencyKey', execution.idempotency_key,
    'audit', jsonb_build_object(
      'accountId', execution.account_id,
      'personId', execution.person_id,
      'actorId', execution.actor_id,
      'status', 'completed',
      'recoveredFromDurableProviderRequest', true
    ),
    'data', jsonb_build_object(
      'appointmentId', appointment.id,
      'providerId', appointment.provider_id,
      'personId', appointment.person_id,
      'status', 'pending'
    )
  );
  return public.finish_whatsmedi_gate5_action(
    execution.id,
    recovered,
    jsonb_build_array(
      jsonb_build_object(
        'stage', 'durable_provider_request_reconciliation',
        'executionId', execution.id,
        'at', now()
      )
    )
  );
end $$;

revoke all on function public.reconcile_whatsmedi_gate5_action(uuid)
  from public, anon, authenticated;
grant execute on function public.reconcile_whatsmedi_gate5_action(uuid)
  to service_role;

commit;
