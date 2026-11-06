begin;
create or replace function public.whatsmedi_supply_consent(p_account uuid,p_person uuid,p_actor uuid) returns void
language plpgsql security definer set search_path=public,pg_catalog as $$
begin
 perform 1 from public.whatsmedi_person_accounts where account_id=p_account and person_id=p_person and status='active' for share;
 if not found then raise exception 'Active subject required' using errcode='42501'; end if;
 perform 1 from public.whatsmedi_person_authorizations a
 where a.account_id=p_account and a.person_id=p_person and a.purpose='appointment_booking'
 and a.status='active' and a.relationship='self' and a.granted_at<=now() and (a.expires_at is null or a.expires_at>now())
 and (a.actor_type='patient' and (a.actor_id=p_person::text or exists(select 1 from public.whatsmedi_seeker_person_bindings b where b.account_id=p_account and b.person_id=p_person and b.user_id=p_actor and b.relationship='self' and b.status='active' and a.actor_id=p_actor::text)));
 if not found then raise exception 'Current booking authorization required' using errcode='42501'; end if;
end; $$;
create or replace function public.whatsmedi_marketplace_match(p_account uuid,p_actor uuid,p_person uuid,p_input jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare row record; authority jsonb; mid uuid; results jsonb:='[]'; expires timestamptz;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
 perform public.whatsmedi_require_operator(p_account,p_actor);
 perform public.whatsmedi_require_consent(p_account,p_person,p_actor,'care_coordination');
 perform public.whatsmedi_supply_consent(p_account,p_person,p_actor);
 for row in select a.*,s.account_id provider_account_id,o.id offering_id,o.version offering_version,o.terms,o.price_minor,o.currency from public.whatsmedi_supply_slots a join public.whatsmedi_services s on s.id=a.service_id and s.account_id=a.account_id join public.whatsmedi_marketplace_offerings o on o.service_id=s.id and o.account_id=s.account_id and o.active where s.capability_code=p_input->>'capability' and s.location_code=p_input->>'location' and s.delivery_mode=p_input->>'deliveryMode' and a.state='open' and a.starts_at>now() and a.starts_at>=(p_input->>'from')::timestamptz and a.ends_at<=(p_input->>'to')::timestamptz and (select count(*) from public.whatsmedi_provider_requests r where r.provider_account_id=a.account_id and r.slot_id=a.id and (r.state in ('accepted','completed') or (r.state='reserved' and r.reservation_expires_at>now())))<a.capacity order by a.starts_at,a.id limit 20 loop
  begin authority:=public.whatsmedi_supply_authority(row.service_id); exception when insufficient_privilege then continue; end;
  expires:=least(now()+interval '5 minutes',row.starts_at,(authority->>'verificationExpiresAt')::timestamptz);
  authority:=authority||jsonb_build_object('slotId',row.id,'slotVersion',row.version,'startsAt',row.starts_at,'endsAt',row.ends_at,'timezone',row.timezone,'offeringId',row.offering_id,'offeringVersion',row.offering_version,'terms',row.terms,'priceMinor',row.price_minor,'currency',row.currency,'eligibility','appointment_request_only','clinicalEligibilityEstablished',false);
  insert into public.whatsmedi_marketplace_matches(account_id,provider_account_id,person_id,offering_id,slot_id,slot_version,offering_version,provenance,expires_at,correlation_id) values(p_account,row.provider_account_id,p_person,row.offering_id,row.id,row.version,row.offering_version,authority,expires,coalesce(p_input->>'correlationId',gen_random_uuid()::text)) returning id into mid;
  results:=results||jsonb_build_array(authority||jsonb_build_object('matchId',mid,'expiresAt',expires));
 end loop; return results;
end; $$;
revoke all on function public.whatsmedi_supply_consent(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.whatsmedi_supply_consent(uuid,uuid,uuid) to service_role;
commit;
