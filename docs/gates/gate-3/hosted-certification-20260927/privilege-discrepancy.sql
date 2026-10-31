select current_user as effective_user,current_setting('transaction_read_only') as read_only,
 pg_catalog.has_function_privilege('service_role','public.whatsmedi_health_os_guard(uuid,uuid,uuid,text,boolean)','EXECUTE') as service_can_execute_guard,
 pg_catalog.has_function_privilege('service_role','public.whatsmedi_health_os_immutable_event()','EXECUTE') as service_can_execute_trigger_function,
 pg_catalog.has_function_privilege('anon','public.whatsmedi_health_os_record(uuid,uuid,jsonb)','EXECUTE') as anon_can_execute_record,
 pg_catalog.has_function_privilege('authenticated','public.whatsmedi_health_os_record(uuid,uuid,jsonb)','EXECUTE') as authenticated_can_execute_record,
 (select jsonb_agg(jsonb_build_object('owner',pg_catalog.pg_get_userbyid(d.defaclrole),'schema',n.nspname,'object_type',d.defaclobjtype,'acl',d.defaclacl)) from pg_catalog.pg_default_acl d left join pg_catalog.pg_namespace n on n.oid=d.defaclnamespace where d.defaclobjtype='f') as default_function_acls,
 (select count(*) from supabase_migrations.schema_migrations where version='20260927090000') as history_rows;
