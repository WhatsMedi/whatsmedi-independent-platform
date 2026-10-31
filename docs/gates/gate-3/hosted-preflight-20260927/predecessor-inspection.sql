select
 pg_catalog.to_regprocedure('public.whatsmedi_journey_attribution()') as journey_attribution_function,
 pg_catalog.to_regprocedure('public.whatsmedi_journey_step_shape()') as journey_step_shape_function,
 pg_catalog.to_regprocedure('public.whatsmedi_claim_provider_inbound(uuid,uuid,uuid,text,text,text,text)') as signed_provider_claim,
 pg_catalog.to_regclass('public.whatsmedi_journey_steps_sequence') as sequence_index,
 (select jsonb_agg(jsonb_build_object('table',c.relname,'column',a.attname)) from pg_catalog.pg_attribute a join pg_catalog.pg_class c on c.oid=a.attrelid join pg_catalog.pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and not a.attisdropped and ((c.relname='whatsmedi_journeys' and a.attname='created_by') or (c.relname='whatsmedi_journey_steps' and a.attname in ('step_type','status','sequence','assigned_user_id')))) as expected_columns,
 (select jsonb_agg(t.tgname) from pg_catalog.pg_trigger t where t.tgname in ('whatsmedi_journeys_attribution','whatsmedi_journey_steps_shape','whatsmedi_health_os_history_guard')) as expected_triggers,
 (select jsonb_agg(version) from supabase_migrations.schema_migrations where version in ('20260926090000','20260926120000','20260926121000','20260926122000','20260926123000','20260926140000','20260927090000')) as recorded_versions;
