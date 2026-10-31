select jsonb_build_object(
 'actors',(select jsonb_agg(jsonb_build_object('id',u.id,'run_owned',u.raw_user_meta_data->>'gate3_run_id'='320fd2b0-3786-435d-8e10-7051481f2941','banned',u.banned_until>now(),'role',p.account_role,'sessions',(select count(*) from auth.sessions s where s.user_id=u.id),'usable_refresh_tokens',(select count(*) from auth.refresh_tokens r where r.user_id=u.id::text and not r.revoked))) from auth.users u join public.profiles p on p.user_id=u.id where u.id in ('52ce074b-5c3d-4c94-91f3-d56aef256822','2b30e7a9-c18e-4d09-8249-1d0f719d5654')),
 'active_consents',(select count(*) from public.whatsmedi_person_authorizations where account_id in ('a9eaaac4-0fb7-4097-8c8f-ad12cf4d8783','20944745-f7db-4944-88c6-f3bb8014b821') and status='active'),
 'active_providers',(select count(*) from public.whatsmedi_providers where account_id='a9eaaac4-0fb7-4097-8c8f-ad12cf4d8783' and active),
 'active_services',(select count(*) from public.whatsmedi_services where account_id='a9eaaac4-0fb7-4097-8c8f-ad12cf4d8783' and active),
 'helper_execute',has_function_privilege('service_role','public.whatsmedi_health_os_guard(uuid,uuid,uuid,text,boolean)','EXECUTE'),
 'trigger_execute',has_function_privilege('service_role','public.whatsmedi_health_os_immutable_event()','EXECUTE'),
 'record_execute',has_function_privilege('service_role','public.whatsmedi_health_os_record(uuid,uuid,jsonb)','EXECUTE'),
 'snapshot_execute',has_function_privilege('service_role','public.whatsmedi_health_os_snapshot(uuid,uuid,uuid,text)','EXECUTE'),
 'target_history_count',(select count(*) from supabase_migrations.schema_migrations where version='20260927090000'),
 'history_count',(select count(*) from supabase_migrations.schema_migrations)
) as verification;
