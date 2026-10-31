-- READ ONLY. Capture after applying the three Batch 2 migrations in timestamp order.
select proname,prosecdef,proconfig,proacl from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and proname in ('whatsmedi_operate','whatsmedi_patient_360','whatsmedi_provider_experience','whatsmedi_crm_transaction','whatsmedi_operate_transaction','whatsmedi_patient_360_projection');
select tablename,rowsecurity from pg_tables where schemaname='public' and tablename like 'whatsmedi_%' order by tablename;
select code,label from public.whatsmedi_provider_types order by code;
select code,permissions from public.whatsmedi_operational_roles order by code;
select p.proname,pg_get_function_identity_arguments(p.oid),md5(pg_get_functiondef(p.oid)) definition_hash
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('claim_whatsmedi_action','create_whatsmedi_action_appointment','finish_whatsmedi_action','resolve_whatsmedi_identity');
