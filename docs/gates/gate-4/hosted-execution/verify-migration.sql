select jsonb_build_object(
 'captured_at',now(),
 'functions',(select jsonb_agg(jsonb_build_object('name',p.proname,'arguments',pg_catalog.pg_get_function_identity_arguments(p.oid),'body',p.prosrc,'owner',pg_catalog.pg_get_userbyid(p.proowner),'security_definer',p.prosecdef,'config',p.proconfig,'acl',p.proacl,'anon_execute',pg_catalog.has_function_privilege('anon',p.oid,'EXECUTE'),'authenticated_execute',pg_catalog.has_function_privilege('authenticated',p.oid,'EXECUTE'),'service_execute',pg_catalog.has_function_privilege('service_role',p.oid,'EXECUTE')) order by p.proname) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like '%whatsmedi_gate4%'),
 'triggers',(select jsonb_agg(jsonb_build_object('name',t.tgname,'enabled',t.tgenabled,'definition',pg_catalog.pg_get_triggerdef(t.oid))) from pg_catalog.pg_trigger t where t.tgname in ('whatsmedi_gate4_execution_history','whatsmedi_gate4_event_history')),
 'history',(select jsonb_agg(jsonb_build_object('version',version,'name',name,'statements',statements)) from supabase_migrations.schema_migrations where version='20260927110000')
) as verification;
