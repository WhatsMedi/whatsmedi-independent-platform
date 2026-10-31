-- PROPOSED READ-ONLY CATALOG CHECK. Not executed against hosted Supabase.
select current_database(), current_user, version();
select version, name from supabase_migrations.schema_migrations order by version;
select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) arguments,
       md5(pg_get_functiondef(p.oid)) definition_md5, p.prosecdef, p.proconfig, p.proacl
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and (p.proname like '%whatsmedi%' or p.proname='update_updated_at_column')
order by p.proname, arguments;
select c.relname, c.relrowsecurity, c.relforcerowsecurity, c.relacl
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r' and c.relname like 'whatsmedi_%' order by c.relname;
select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies where schemaname='public' order by tablename, policyname;
select to_regclass('public.whatsmedi_health_ingests') ledger,
 to_regprocedure('public.whatsmedi_health_os_record(uuid,uuid,jsonb)') record_rpc,
 to_regprocedure('public.whatsmedi_health_os_snapshot(uuid,uuid,uuid,text)') snapshot_rpc;
select tgname, pg_get_triggerdef(oid) from pg_trigger
where tgname='whatsmedi_health_os_history_guard';
