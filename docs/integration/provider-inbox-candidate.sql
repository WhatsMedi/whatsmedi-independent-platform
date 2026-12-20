-- Review only. Requires the approved interaction and provider category contracts,
-- provider account binding, eligibility and recovery provenance. Never auto-apply.
begin;
create or replace function public.whatsmedi_provider_inbox(p_account uuid,p_actor uuid,p_provider uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare result jsonb;
begin
 perform public.whatsmedi_supply_owner(p_account,p_actor,p_provider);
 select coalesce(jsonb_agg(jsonb_build_object(
   'requestId',r.id,'state',r.state,'version',r.version,'reservationExpiresAt',r.reservation_expires_at,
   'reservationExpired',r.state='reserved' and r.reservation_expires_at<=now(),'correlationId',r.correlation_id,
   'serviceId',a.service_id,'startsAt',a.starts_at,'endsAt',a.ends_at,'timezone',a.timezone,
   'eligibilityProvenance',coalesce(r.eligibility_provenance,jsonb_build_object('decision','UNKNOWN_HISTORICAL')),
   'recoveryProvenance',r.recovery_provenance, 'clarification',clarification.value
 ) order by r.created_at),'[]') into result
 from public.whatsmedi_provider_requests r join public.whatsmedi_supply_slots a on a.id=r.slot_id and a.account_id=r.provider_account_id
 left join lateral (
    select jsonb_build_object(
      'interactionId',requested.id,
      'question',requested.question,
      'status',requested.state,
      'reply',reply.reply,
      'replyId',reply.id,
      'version',requested.request_version
    ) as value
    from public.whatsmedi_provider_request_interactions requested
    left join lateral (
      select response.id,response.reply
        from public.whatsmedi_provider_request_interactions response
       where response.account_id=r.account_id
         and response.request_id=r.id
         and response.person_id=r.person_id
         and response.provider_id=r.provider_id
         and response.interaction_type='clarification_reply'
         and response.parent_interaction_id=requested.id
       order by response.created_at desc, response.id desc
       limit 1
    ) reply on true
    where requested.account_id=r.account_id
      and requested.person_id=r.person_id
      and requested.provider_id=r.provider_id
      and requested.request_id=r.id
      and requested.interaction_type='clarification'
    order by requested.created_at desc, requested.id desc
    limit 1
  ) clarification on true
 where r.provider_account_id=p_account and r.provider_id=p_provider
 and exists(select 1 from public.whatsmedi_action_executions e where e.id=r.id and e.status='completed' and e.result->>'status'='completed')
 and exists(select 1 from public.whatsmedi_person_accounts pa where pa.account_id=r.account_id and pa.person_id=r.person_id and pa.status='active')
 and exists(select 1 from public.whatsmedi_person_authorizations c where c.account_id=r.account_id and c.person_id=r.person_id and c.actor_type='patient' and c.actor_id=r.person_id::text and c.relationship='self' and c.purpose='appointment_booking' and c.status='active' and c.granted_at<=now() and (c.expires_at is null or c.expires_at>now()));
 return result;
end $$;
revoke all on function public.whatsmedi_provider_inbox(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.whatsmedi_provider_inbox(uuid,uuid,uuid) to service_role;
commit;
