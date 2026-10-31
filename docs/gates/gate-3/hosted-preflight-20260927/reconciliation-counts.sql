select now() as inspected_at,current_user as effective_user,current_setting('transaction_read_only') as read_only,
 (select count(*) from public.whatsmedi_journeys) as existing_journeys,
 (select count(*) from public.whatsmedi_journey_steps) as existing_journey_steps,
 (select count(*) from public.whatsmedi_health_events where metadata->>'gate'='3') as existing_gate3_tagged_events,
 pg_catalog.to_regprocedure('public.whatsmedi_require_permission(uuid,uuid,text)') as permission_dependency,
 pg_catalog.to_regprocedure('public.whatsmedi_patient_360(uuid,uuid,uuid)') as patient360_dependency,
 pg_catalog.to_regprocedure('public.whatsmedi_operate(uuid,uuid,text,text,jsonb)') as operational_dependency;
