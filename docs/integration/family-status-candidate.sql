-- Review before rollout. Do not grant direct access to the caregiver ledger.
create or replace function public.whatsmedi_family_status_grants(p_account uuid,p_actor uuid)
returns table(id uuid,person_id uuid,grantor_user_id uuid,caregiver_user_id uuid,status text,expires_at timestamptz)
language sql security definer stable set search_path=pg_catalog,public as $$
 select g.id,g.person_id,g.grantor_user_id,g.caregiver_user_id,g.status,g.expires_at
 from public.whatsmedi_caregiver_grants g
 where auth.role()='service_role' and g.account_id=p_account
 and exists(select 1 from public.profiles p where p.user_id=p_actor and p.account_id=p_account)
 and p_actor in (g.grantor_user_id,g.caregiver_user_id)
 and g.permissions=array['VIEW_REQUEST_STATUS']::text[]
 and g.status in ('active','pending')
 order by g.created_at desc
$$;
revoke all on function public.whatsmedi_family_status_grants(uuid,uuid) from public,anon,authenticated;
grant execute on function public.whatsmedi_family_status_grants(uuid,uuid) to service_role;
