-- PROPOSED CATALOG ASSERTIONS ONLY. Not executed against hosted Supabase.
do $$
declare role_name text; fn text;
begin
 if not exists(select 1 from pg_class where oid=to_regclass('public.whatsmedi_health_ingests') and relrowsecurity) then raise exception 'Missing ledger RLS'; end if;
 if (select count(*) from information_schema.columns where table_schema='public' and table_name='whatsmedi_health_ingests') <> 7 then raise exception 'Unexpected ledger shape'; end if;
 if not exists(select 1 from pg_constraint where conrelid='public.whatsmedi_health_ingests'::regclass and contype='p' and pg_get_constraintdef(oid)='PRIMARY KEY (account_id, person_id, ingest_key)') then raise exception 'Wrong replay key'; end if;
 if (select count(*) from pg_constraint where conrelid='public.whatsmedi_health_ingests'::regclass and contype='f') <> 3 then raise exception 'Missing scoped references'; end if;
 if not exists(select 1 from pg_trigger where tgname='whatsmedi_health_os_history_guard' and tgrelid='public.whatsmedi_health_events'::regclass and tgenabled='O') then raise exception 'Missing immutable history guard'; end if;
 foreach role_name in array array['anon','authenticated','service_role'] loop
  if has_table_privilege(role_name,'public.whatsmedi_health_ingests','INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'Unexpected ledger mutation privilege: %',role_name; end if;
  foreach fn in array array['public.whatsmedi_health_os_snapshot(uuid,uuid,uuid,text)','public.whatsmedi_health_os_record(uuid,uuid,jsonb)'] loop
   if has_function_privilege(role_name,fn,'execute') is distinct from (role_name='service_role') then raise exception 'Unexpected RPC privilege: % %',role_name,fn; end if;
  end loop;
  if has_function_privilege(role_name,'public.whatsmedi_health_os_guard(uuid,uuid,uuid,text,boolean)','execute') then raise exception 'Guard executable directly'; end if;
 end loop;
end $$;
select p.proname, pg_get_function_identity_arguments(p.oid), pg_get_functiondef(p.oid)
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('whatsmedi_health_os_guard','whatsmedi_health_os_record','whatsmedi_health_os_snapshot','whatsmedi_health_os_immutable_event');
select conname, pg_get_constraintdef(oid) from pg_constraint where conrelid='public.whatsmedi_health_ingests'::regclass;
select indexdef from pg_indexes where schemaname='public' and tablename='whatsmedi_health_ingests';
