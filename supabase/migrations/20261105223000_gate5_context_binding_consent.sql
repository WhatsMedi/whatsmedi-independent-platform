begin;

create or replace function public.whatsmedi_gate5_context(p_account uuid,p_person uuid,p_match uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare m public.whatsmedi_marketplace_matches; a public.whatsmedi_supply_slots; o public.whatsmedi_marketplace_offerings; supply jsonb;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
  perform 1 from public.whatsmedi_person_authorizations pa
  where pa.account_id=p_account and pa.person_id=p_person and pa.actor_type='patient'
    and pa.purpose='appointment_booking' and pa.relationship='self' and pa.status='active'
    and pa.granted_at<=now() and (pa.expires_at is null or pa.expires_at>now())
    and (pa.actor_id=p_person::text or exists (
      select 1 from public.whatsmedi_seeker_person_bindings b
      where b.account_id=p_account and b.person_id=p_person and b.user_id::text=pa.actor_id
        and b.relationship='self' and b.status='active'
    )) for share;
  if not found then raise exception 'Current booking authorization required' using errcode='42501'; end if;
  select * into m from public.whatsmedi_marketplace_matches where id=p_match and account_id=p_account and person_id=p_person;
  if m.id is null or m.expires_at<=now() then raise exception 'Current scoped match required' using errcode='42501'; end if;
  select * into a from public.whatsmedi_supply_slots where id=m.slot_id;
  select * into o from public.whatsmedi_marketplace_offerings where id=m.offering_id;
  supply:=public.whatsmedi_supply_authority(a.service_id);
  if a.state<>'open' or a.starts_at<=now() or a.version<>m.slot_version or o.version<>m.offering_version or not o.active
    or supply is distinct from (m.provenance - array['slotId','slotVersion','startsAt','endsAt','timezone','offeringId','offeringVersion','terms','priceMinor','currency','eligibility','clinicalEligibilityEstablished'])
  then raise exception 'Stale supply or offering' using errcode='23505'; end if;
  return m.provenance||jsonb_build_object('matchId',m.id,'correlationId',m.correlation_id,'expiresAt',m.expires_at);
end $$;

revoke all on function public.whatsmedi_gate5_context(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.whatsmedi_gate5_context(uuid,uuid,uuid) to service_role;
commit;
