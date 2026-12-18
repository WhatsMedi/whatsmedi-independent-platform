-- REVIEW ONLY: run on disposable post-migration DB, never production.
-- ACL preflight is necessary, not sufficient: no RLS or runtime behavior proof.
BEGIN TRANSACTION READ ONLY;
WITH requirements(check_id, kind, object_name, privilege_name, role_name, expected) AS (VALUES
  ('public_whatsmedi_providers_select', 'table', 'public.whatsmedi_providers', 'SELECT', 'service_role', true),
  ('public_whatsmedi_providers_lock', 'column', 'public.whatsmedi_providers', 'UPDATE', 'service_role', true),
  ('auth_users_select', 'table', 'auth.users', 'SELECT', 'service_role', true),
  ('auth_users_lock', 'column', 'auth.users', 'UPDATE', 'service_role', true),
  ('public_profiles_select', 'table', 'public.profiles', 'SELECT', 'service_role', true),
  ('public_profiles_lock', 'column', 'public.profiles', 'UPDATE', 'service_role', true),
  ('public_whatsmedi_services_select', 'table', 'public.whatsmedi_services', 'SELECT', 'service_role', true),
  ('public_whatsmedi_services_lock', 'column', 'public.whatsmedi_services', 'UPDATE', 'service_role', true),
  ('public_whatsmedi_provider_service_profiles_select', 'table', 'public.whatsmedi_provider_service_profiles', 'SELECT', 'service_role', true),
  ('public_whatsmedi_provider_service_profiles_lock', 'column', 'public.whatsmedi_provider_service_profiles', 'UPDATE', 'service_role', true),
  ('public_whatsmedi_staff_roles_select', 'table', 'public.whatsmedi_staff_roles', 'SELECT', 'service_role', true),
  ('public_whatsmedi_staff_roles_lock', 'column', 'public.whatsmedi_staff_roles', 'UPDATE', 'service_role', true),
  ('public_whatsmedi_provider_requests_select', 'table', 'public.whatsmedi_provider_requests', 'SELECT', 'service_role', true),
  ('public_whatsmedi_provider_requests_lock', 'column', 'public.whatsmedi_provider_requests', 'UPDATE', 'service_role', true),
  ('public_whatsmedi_supply_slots_select', 'table', 'public.whatsmedi_supply_slots', 'SELECT', 'service_role', true),
  ('public_whatsmedi_supply_slots_lock', 'column', 'public.whatsmedi_supply_slots', 'UPDATE', 'service_role', true),
  ('public_whatsmedi_reception_delegations_select', 'table', 'public.whatsmedi_reception_delegations', 'SELECT', 'service_role', true),
  ('public_whatsmedi_reception_delegations_lock', 'column', 'public.whatsmedi_reception_delegations', 'UPDATE', 'service_role', true),
  ('public_whatsmedi_provider_queue_entries_select', 'table', 'public.whatsmedi_provider_queue_entries', 'SELECT', 'service_role', true),
  ('public_whatsmedi_provider_queue_entries_lock', 'column', 'public.whatsmedi_provider_queue_entries', 'UPDATE', 'service_role', true),
  ('public_whatsmedi_operational_commands_select', 'table', 'public.whatsmedi_operational_commands', 'SELECT', 'service_role', true),
  ('public_whatsmedi_operational_commands_insert', 'table', 'public.whatsmedi_operational_commands', 'INSERT', 'service_role', true),
  ('public_whatsmedi_provider_queue_entries_insert', 'table', 'public.whatsmedi_provider_queue_entries', 'INSERT', 'service_role', true),
  ('public_whatsmedi_provider_queue_entries_update', 'table', 'public.whatsmedi_provider_queue_entries', 'UPDATE', 'service_role', true),
  ('public_whatsmedi_reception_delegations_insert', 'table', 'public.whatsmedi_reception_delegations', 'INSERT', 'service_role', true),
  ('public_whatsmedi_reception_delegations_update', 'table', 'public.whatsmedi_reception_delegations', 'UPDATE', 'service_role', true),
  ('audit_insert', 'table', 'public.whatsmedi_ai_audit', 'INSERT', 'service_role', true),
  ('public_usage', 'schema', 'public', 'USAGE', 'service_role', true),
  ('auth_usage', 'schema', 'auth', 'USAGE', 'service_role', true),
  ('consent_execute', 'function', 'public.whatsmedi_supply_consent(uuid,uuid)', 'EXECUTE', 'service_role', true),
  ('consent_anon_denied', 'function', 'public.whatsmedi_supply_consent(uuid,uuid)', 'EXECUTE', 'anon', false),
  ('consent_authenticated_denied', 'function', 'public.whatsmedi_supply_consent(uuid,uuid)', 'EXECUTE', 'authenticated', false),
  ('provider_outbox_execute', 'function', 'public.whatsmedi_provider_whatsapp_enqueue(uuid,uuid,uuid,uuid,text,text,jsonb,text,text)', 'EXECUTE', 'service_role', true),
  ('provider_outbox_anon_denied', 'function', 'public.whatsmedi_provider_whatsapp_enqueue(uuid,uuid,uuid,uuid,text,text,jsonb,text,text)', 'EXECUTE', 'anon', false),
  ('provider_outbox_authenticated_denied', 'function', 'public.whatsmedi_provider_whatsapp_enqueue(uuid,uuid,uuid,uuid,text,text,jsonb,text,text)', 'EXECUTE', 'authenticated', false),
  ('authorize_execute', 'function', 'public.whatsmedi_reception_authorize(uuid,uuid,uuid,uuid,text)', 'EXECUTE', 'service_role', true),
  ('authorize_anon_denied', 'function', 'public.whatsmedi_reception_authorize(uuid,uuid,uuid,uuid,text)', 'EXECUTE', 'anon', false),
  ('authorize_authenticated_denied', 'function', 'public.whatsmedi_reception_authorize(uuid,uuid,uuid,uuid,text)', 'EXECUTE', 'authenticated', false),
  ('manage_execute', 'function', 'public.whatsmedi_reception_manage(uuid,uuid,uuid,uuid,uuid,text,timestamptz)', 'EXECUTE', 'service_role', true),
  ('manage_anon_denied', 'function', 'public.whatsmedi_reception_manage(uuid,uuid,uuid,uuid,uuid,text,timestamptz)', 'EXECUTE', 'anon', false),
  ('manage_authenticated_denied', 'function', 'public.whatsmedi_reception_manage(uuid,uuid,uuid,uuid,uuid,text,timestamptz)', 'EXECUTE', 'authenticated', false),
  ('read_execute', 'function', 'public.whatsmedi_reception_queue_read(uuid,uuid,uuid,uuid)', 'EXECUTE', 'service_role', true),
  ('read_anon_denied', 'function', 'public.whatsmedi_reception_queue_read(uuid,uuid,uuid,uuid)', 'EXECUTE', 'anon', false),
  ('read_authenticated_denied', 'function', 'public.whatsmedi_reception_queue_read(uuid,uuid,uuid,uuid)', 'EXECUTE', 'authenticated', false),
  ('checkin_execute', 'function', 'public.whatsmedi_reception_queue_checkin(uuid,uuid,uuid,uuid,uuid,text)', 'EXECUTE', 'service_role', true),
  ('checkin_anon_denied', 'function', 'public.whatsmedi_reception_queue_checkin(uuid,uuid,uuid,uuid,uuid,text)', 'EXECUTE', 'anon', false),
  ('checkin_authenticated_denied', 'function', 'public.whatsmedi_reception_queue_checkin(uuid,uuid,uuid,uuid,uuid,text)', 'EXECUTE', 'authenticated', false),
  ('transition_execute', 'function', 'public.whatsmedi_reception_queue_transition(uuid,uuid,uuid,uuid,uuid,text,text)', 'EXECUTE', 'service_role', true),
  ('transition_anon_denied', 'function', 'public.whatsmedi_reception_queue_transition(uuid,uuid,uuid,uuid,uuid,text,text)', 'EXECUTE', 'anon', false),
  ('transition_authenticated_denied', 'function', 'public.whatsmedi_reception_queue_transition(uuid,uuid,uuid,uuid,uuid,text,text)', 'EXECUTE', 'authenticated', false),
  ('delegation_anon_select_denied', 'column', 'public.whatsmedi_reception_delegations', 'SELECT', 'anon', false),
  ('delegation_anon_insert_denied', 'column', 'public.whatsmedi_reception_delegations', 'INSERT', 'anon', false),
  ('delegation_anon_update_denied', 'column', 'public.whatsmedi_reception_delegations', 'UPDATE', 'anon', false),
  ('delegation_anon_delete_denied', 'table', 'public.whatsmedi_reception_delegations', 'DELETE', 'anon', false),
  ('delegation_authenticated_select_denied', 'column', 'public.whatsmedi_reception_delegations', 'SELECT', 'authenticated', false),
  ('delegation_authenticated_insert_denied', 'column', 'public.whatsmedi_reception_delegations', 'INSERT', 'authenticated', false),
  ('delegation_authenticated_update_denied', 'column', 'public.whatsmedi_reception_delegations', 'UPDATE', 'authenticated', false),
  ('delegation_authenticated_delete_denied', 'table', 'public.whatsmedi_reception_delegations', 'DELETE', 'authenticated', false)
), resolved AS (
 SELECT *, to_regrole(role_name)::oid AS role_oid,
 CASE kind WHEN 'function' THEN to_regprocedure(object_name)::oid
 WHEN 'schema' THEN to_regnamespace(object_name)::oid
 ELSE to_regclass(object_name)::oid END AS object_oid
 FROM requirements
), observed AS (
 SELECT *, CASE WHEN role_oid IS NULL OR object_oid IS NULL THEN NULL
 WHEN kind='function' THEN has_function_privilege(role_oid,object_oid,privilege_name)
 WHEN kind='schema' THEN has_schema_privilege(role_oid,object_oid,privilege_name)
 WHEN kind='column' THEN has_any_column_privilege(role_oid,object_oid,privilege_name)
 ELSE has_table_privilege(role_oid,object_oid,privilege_name) END AS granted
 FROM resolved
)
SELECT jsonb_agg(jsonb_build_object('id',check_id,'expected',expected,'granted',granted) ORDER BY check_id) AS preflight_results
FROM observed;
ROLLBACK;
