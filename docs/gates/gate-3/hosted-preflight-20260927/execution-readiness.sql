select now() as inspected_at,current_user as effective_user,current_setting('transaction_read_only') as read_only,
 pg_catalog.to_regclass('public.whatsmedi_health_ingests') as gate3_ledger,
 (select count(*) from supabase_migrations.schema_migrations where version='20260927090000') as gate3_history_rows,
 (select count(*) from public.whatsmedi_journeys) as journey_rows,
 (select count(*) from public.whatsmedi_journey_steps) as step_rows,
 (select count(*) from public.whatsmedi_health_events where metadata->>'gate'='3') as gate3_tagged_event_rows,
 (select jsonb_agg(jsonb_build_object('actor_id',f.actor_id,'account_id',f.account_id,
   'matching_profile_exists',exists(select 1 from public.profiles p where p.user_id=f.actor_id and p.account_id=f.account_id),
   'matching_account_exists',exists(select 1 from public.accounts a where a.id=f.account_id)))
  from (values
   ('319b8507-e61e-4133-8471-3cda47344f3c'::uuid,'7a24de39-8fcf-4bd2-82ab-22e677a0db38'::uuid),
   ('9b56d3b9-f1bf-429a-b415-a0ffcd64b78e'::uuid,'73f22f7e-01b4-457f-a1cb-4de1483629dc'::uuid),
   ('f943023b-92ce-4907-a9f3-596021ec78b7'::uuid,'dd786ade-3d5e-466d-acd6-1704b8bfda9b'::uuid)
  ) f(actor_id,account_id)) as documented_synthetic_actors;
