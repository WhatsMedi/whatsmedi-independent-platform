select jsonb_build_object(
 'captured_at',now(),
 'history',(select jsonb_agg(jsonb_build_object('version',version,'name',name,'statement_hash',md5(statements::text)) order by version) from supabase_migrations.schema_migrations),
 'gate4_functions',(select count(*) from pg_catalog.pg_proc where proname like '%whatsmedi_gate4%'),
 'synthetic_auth_collisions',(select count(*) from auth.users where email in ('gate4-20260927-provider@example.invalid','gate4-20260927-outsider@example.invalid') or phone in ('12025550188','12025550190')),
 'synthetic_contact_collisions',(select count(*) from public.contacts where regexp_replace(phone,'[^0-9]','','g') in ('12025550188','12025550189','12025550190'))
) as preflight;
