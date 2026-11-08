
create or replace function public.whatsmedi_gate5_context(
  p_account uuid,
  p_person uuid,
  p_match uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  m public.whatsmedi_marketplace_matches;
  a public.whatsmedi_supply_slots;
  o public.whatsmedi_marketplace_offerings;
  supply jsonb;
  matched_supply jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  perform public.whatsmedi_supply_consent(p_account,p_person);

  select * into m
  from public.whatsmedi_marketplace_matches
  where id=p_match and account_id=p_account and person_id=p_person;

  if m.id is null or m.expires_at<=now() then
    raise exception 'Current scoped match required' using errcode='42501';
  end if;

  select * into a
  from public.whatsmedi_supply_slots
  where id=m.slot_id;

  select * into o
  from public.whatsmedi_marketplace_offerings
  where id=m.offering_id;

  supply:=public.whatsmedi_supply_authority(a.service_id);

  matched_supply:=jsonb_build_object(
    'clinicId',m.provenance->'clinicId',
    'location',m.provenance->'location',
    'serviceId',m.provenance->'serviceId',
    'capability',m.provenance->'capability',
    'providerId',m.provenance->'providerId',
    'serviceName',m.provenance->'serviceName',
    'deliveryMode',m.provenance->'deliveryMode',
    'durationMinutes',m.provenance->'durationMinutes',
    'providerAccountId',m.provenance->'providerAccountId',
    'verificationExpiresAt',m.provenance->'verificationExpiresAt',
    'verificationReference',m.provenance->'verificationReference'
  );

  if a.state<>'open'
     or a.starts_at<=now()
     or a.version<>m.slot_version
     or o.version<>m.offering_version
     or not o.active
     or supply is distinct from matched_supply then
    raise exception 'Stale supply or offering' using errcode='23505';
  end if;

  if m.provenance->'canonicalEligibility'->>'decision'
     is distinct from 'ELIGIBLE' then
    raise exception 'Eligible canonical match required' using errcode='42501';
  end if;

  return m.provenance||jsonb_build_object(
    'matchId',m.id,
    'correlationId',m.correlation_id,
    'expiresAt',m.expires_at
  );
end;
$$;

revoke execute on function public.whatsmedi_gate5_context(uuid,uuid,uuid)
from public, anon, authenticated;
grant execute on function public.whatsmedi_gate5_context(uuid,uuid,uuid)
to service_role;

