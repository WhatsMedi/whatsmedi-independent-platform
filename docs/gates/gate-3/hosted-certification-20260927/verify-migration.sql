select jsonb_build_object(
 'read_only',current_setting('transaction_read_only'),
 'functions',(select jsonb_agg(jsonb_build_object('name',p.proname,'arguments',pg_catalog.pg_get_function_identity_arguments(p.oid),'body',p.prosrc,'security_definer',p.prosecdef,'config',p.proconfig,'acl',p.proacl)) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('whatsmedi_health_os_guard','whatsmedi_health_os_snapshot','whatsmedi_health_os_record','whatsmedi_health_os_immutable_event')),
 'ledger',(select jsonb_build_object('rls',c.relrowsecurity,'acl',c.relacl) from pg_catalog.pg_class c where c.oid=pg_catalog.to_regclass('public.whatsmedi_health_ingests')),
 'columns',(select jsonb_agg(jsonb_build_object('name',column_name,'type',udt_name,'nullable',is_nullable)) from information_schema.columns where table_schema='public' and table_name='whatsmedi_health_ingests'),
 'constraints',(select jsonb_agg(pg_catalog.pg_get_constraintdef(c.oid)) from pg_catalog.pg_constraint c where c.conrelid=pg_catalog.to_regclass('public.whatsmedi_health_ingests')),
 'trigger',(select jsonb_build_object('enabled',t.tgenabled,'definition',pg_catalog.pg_get_triggerdef(t.oid)) from pg_catalog.pg_trigger t where t.tgname='whatsmedi_health_os_history_guard'),
 'ledger_policies',(select count(*) from pg_catalog.pg_policies where schemaname='public' and tablename='whatsmedi_health_ingests'),
 'history_columns',(select jsonb_agg(jsonb_build_object('name',a.attname,'not_null',a.attnotnull,'type',pg_catalog.format_type(a.atttypid,a.atttypmod),'expression',pg_catalog.pg_get_expr(d.adbin,d.adrelid))) from pg_catalog.pg_attribute a left join pg_catalog.pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where a.attrelid='supabase_migrations.schema_migrations'::regclass and a.attnum>0 and not a.attisdropped),
 'history',(select jsonb_agg(jsonb_build_object('version',version,'name',name)) from supabase_migrations.schema_migrations where version='20260927090000')
) as verification;
