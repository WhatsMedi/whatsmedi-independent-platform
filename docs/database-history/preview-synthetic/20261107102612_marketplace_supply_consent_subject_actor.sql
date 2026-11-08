
create or replace function public.whatsmedi_supply_consent(
  p_account uuid,
  p_person uuid,
  p_subject_actor uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if p_subject_actor is distinct from p_person then
    raise exception 'Subject actor must match self person'
      using errcode='42501';
  end if;

  perform public.whatsmedi_supply_consent(p_account,p_person);
end;
$$;

revoke execute on function public.whatsmedi_supply_consent(uuid,uuid,uuid)
from public, anon, authenticated;

grant execute on function public.whatsmedi_supply_consent(uuid,uuid,uuid)
to service_role;

