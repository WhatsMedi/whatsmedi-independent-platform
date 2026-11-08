
create or replace function public.whatsmedi_health_os_guard(
  p_account uuid,
  p_actor uuid,
  p_person uuid,
  p_purpose text,
  p_write boolean
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  perform public.whatsmedi_health_os_access_guard(
    p_account,p_actor,p_person,p_purpose,p_write
  );
end;
$$;

revoke execute on function public.whatsmedi_health_os_guard(uuid,uuid,uuid,text,boolean)
from public,anon,authenticated;
grant execute on function public.whatsmedi_health_os_guard(uuid,uuid,uuid,text,boolean)
to service_role;
