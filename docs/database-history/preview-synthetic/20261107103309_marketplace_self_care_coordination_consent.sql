
create or replace function public.whatsmedi_require_self_consent(
  p_account uuid,
  p_person uuid,
  p_actor uuid,
  p_purpose text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if p_actor is distinct from p_person then
    raise exception 'Self actor required' using errcode='42501';
  end if;

  perform 1
  from public.whatsmedi_person_accounts
  where account_id=p_account and person_id=p_person and status='active'
  for share;
  if not found then
    raise exception 'Active subject required' using errcode='42501';
  end if;

  perform 1
  from public.whatsmedi_person_authorizations
  where account_id=p_account
    and person_id=p_person
    and actor_type='patient'
    and actor_id=p_actor::text
    and relationship='self'
    and purpose=p_purpose
    and status='active'
    and granted_at<=now()
    and (expires_at is null or expires_at>now())
  for share;
  if not found then
    raise exception 'Active self purpose consent required' using errcode='42501';
  end if;
end;
$$;

revoke execute on function public.whatsmedi_require_self_consent(uuid,uuid,uuid,text)
from public, anon, authenticated;
grant execute on function public.whatsmedi_require_self_consent(uuid,uuid,uuid,text)
to service_role;

create or replace function public.whatsmedi_marketplace_match(
  p_account uuid,
  p_actor uuid,
  p_person uuid,
  p_subject_actor uuid,
  p_input jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  row record;
  authority jsonb;
  mid uuid;
  results jsonb := '[]';
  expires timestamptz;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;

  perform public.whatsmedi_require_operator(p_account,p_actor);
  perform public.whatsmedi_require_self_consent(
    p_account,p_person,p_actor,'care_coordination'
  );
  perform public.whatsmedi_supply_consent(p_account,p_person,p_subject_actor);

  for row in
    select a.*, s.account_id provider_account_id, s.active service_active, s.capability_code,
           s.delivery_mode, s.location_code,
           p.active provider_active,
           o.id offering_id,o.version offering_version,o.terms,o.price_minor,o.currency
    from public.whatsmedi_supply_slots a
    join public.whatsmedi_services s on s.id=a.service_id and s.account_id=a.account_id
    join public.whatsmedi_providers p on p.id=s.provider_id and p.account_id=s.account_id
    join public.whatsmedi_marketplace_offerings o
      on o.service_id=s.id and o.account_id=s.account_id and o.active
    where s.capability_code=p_input->>'capability'
      and s.location_code=p_input->>'location'
      and s.delivery_mode=p_input->>'deliveryMode'
      and p.active
      and s.active
      and a.state='open'
      and a.starts_at>now()
      and a.starts_at>=(p_input->>'from')::timestamptz
      and a.ends_at<=(p_input->>'to')::timestamptz
      and (
        select count(*)
        from public.whatsmedi_provider_requests r
        where r.provider_account_id=a.account_id
          and r.slot_id=a.id
          and (
            r.state in ('accepted','completed')
            or (r.state='reserved' and r.reservation_expires_at>now())
          )
      ) < a.capacity
    order by a.starts_at,a.id
    limit 20
  loop
    begin
      authority:=public.whatsmedi_supply_authority(row.service_id);
    exception when insufficient_privilege then
      continue;
    end;

    expires:=least(
      now()+interval '5 minutes',
      row.starts_at,
      (authority->>'verificationExpiresAt')::timestamptz
    );

    authority:=authority||jsonb_build_object(
      'matchId',null,'slotId',row.id,'slotVersion',row.version,
      'startsAt',row.starts_at,'endsAt',row.ends_at,'timezone',row.timezone,
      'offeringId',row.offering_id,'offeringVersion',row.offering_version,
      'terms',row.terms,'priceMinor',row.price_minor,'currency',row.currency,
      'eligibility','appointment_request_only',
      'clinicalEligibilityEstablished',false,
      'providerActive',row.provider_active,'serviceActive',row.service_active,
      'capability',row.capability_code,'supportedChannel',row.delivery_mode,
      'serviceability',jsonb_build_object(
        'location',row.location_code,'matched',true,'source','service.location_code'
      ),
      'availability',jsonb_build_object(
        'state','AVAILABLE','capacity',row.capacity,'slotId',row.id
      ),
      'sourceUpdatedAt',null,
      'verificationExpiresAt',authority->>'verificationExpiresAt',
      'canonicalEligibility',jsonb_build_object(
        'decision','ELIGIBLE',
        'reason','persisted_provider_service_slot_authority',
        'evaluatedAt',now(),
        'engine','marketplace_db_v1'
      )
    );

    insert into public.whatsmedi_marketplace_matches(
      account_id,provider_account_id,person_id,offering_id,slot_id,slot_version,
      offering_version,provenance,expires_at,correlation_id
    )
    values(
      p_account,row.provider_account_id,p_person,row.offering_id,row.id,row.version,
      row.offering_version,authority,expires,
      coalesce(p_input->>'correlationId',gen_random_uuid()::text)
    )
    returning id into mid;

    results:=results||jsonb_build_array(
      authority||jsonb_build_object('matchId',mid,'expiresAt',expires)
    );
  end loop;

  return results;
end;
$$;

revoke execute on function public.whatsmedi_marketplace_match(uuid,uuid,uuid,uuid,jsonb)
from public, anon, authenticated;
grant execute on function public.whatsmedi_marketplace_match(uuid,uuid,uuid,uuid,jsonb)
to service_role;

