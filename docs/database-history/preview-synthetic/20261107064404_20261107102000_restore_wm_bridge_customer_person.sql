create or replace function public.wm_bridge_customer_person(p_account uuid,p_customer uuid)
-- Only this narrow, server-only identity resolver reads protected auth.users.
-- Do not grant service_role direct access to the Auth schema.
returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare people uuid[];
begin
 select array_agg(distinct i.person_id) into people from auth.users u
 join public.profiles p on p.user_id=u.id and p.account_id=p_account
 join public.whatsmedi_whatsapp_identities i on i.account_id=p_account and i.status='active'
  and regexp_replace(i.phone_number,'[^0-9]','','g')=regexp_replace(u.phone,'[^0-9]','','g')
 join public.whatsmedi_person_accounts pa on pa.account_id=p_account and pa.person_id=i.person_id and pa.status='active'
 join public.whatsmedi_person_authorizations a on a.account_id=p_account and a.person_id=i.person_id
  and a.actor_type='patient' and a.actor_id in(p_customer::text,i.person_id::text) and a.relationship='self'
  and a.purpose='medication_action' and a.status='active' and a.granted_at<=now() and (a.expires_at is null or a.expires_at>now())
 where u.id=p_customer and u.phone_confirmed_at is not null and nullif(u.phone,'') is not null;
 if cardinality(people)<>1 or people is null then raise exception 'customer_consent_denied' using errcode='42501'; end if;
 return people[1];
end $$;
revoke all on function public.wm_bridge_customer_person(uuid,uuid) from public;
grant execute on function public.wm_bridge_customer_person(uuid,uuid) to authenticated,service_role;
