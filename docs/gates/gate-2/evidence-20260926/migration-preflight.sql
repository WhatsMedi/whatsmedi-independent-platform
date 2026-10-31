-- READ ONLY. Run in the configured project's SQL editor before applying Batch 2.
select version,name from supabase_migrations.schema_migrations order by version;
select c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in ('accounts','profiles','whatsmedi_crm_actions','whatsmedi_appointments','whatsmedi_follow_ups','whatsmedi_outcomes','whatsmedi_action_executions');
select tablename,policyname,roles,cmd,qual,with_check from pg_policies where schemaname='public' and tablename in ('whatsmedi_crm_actions','whatsmedi_appointments','whatsmedi_follow_ups','whatsmedi_outcomes');
select p.proname,pg_get_function_identity_arguments(p.oid),md5(pg_get_functiondef(p.oid)) definition_hash
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('claim_whatsmedi_action','create_whatsmedi_action_appointment','finish_whatsmedi_action','resolve_whatsmedi_identity');
select column_name,data_type,is_nullable from information_schema.columns where table_schema='public' and table_name='accounts';
-- Gate 1 was manually applied. Do not run it again or invent a migration history record.
