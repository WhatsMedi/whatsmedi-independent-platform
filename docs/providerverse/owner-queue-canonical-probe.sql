-- REVIEW ONLY: run after canonical migration replay and installation of
-- queue-safety-candidate.sql in the disposable CI database. No fixture rows,
-- grants, policy edits, or production calls. All probes roll back.
BEGIN TRANSACTION READ ONLY;
DO $catalog$
DECLARE signature text;
BEGIN
  FOREACH signature IN ARRAY ARRAY[
    'public.whatsmedi_provider_queue_checkin(uuid,uuid,uuid,text)',
    'public.whatsmedi_provider_queue_transition(uuid,uuid,uuid,text,text)'
  ] LOOP
    IF to_regprocedure(signature) IS NULL OR
       NOT has_function_privilege('service_role',signature,'EXECUTE') OR
       has_function_privilege('anon',signature,'EXECUTE') OR
       has_function_privilege('authenticated',signature,'EXECUTE') THEN
      RAISE EXCEPTION 'Owner queue RPC ACL mismatch: %', signature;
    END IF;
  END LOOP;
  IF has_table_privilege('service_role','auth.users','SELECT') OR
     has_table_privilege('service_role','public.whatsmedi_provider_queue_entries','INSERT') OR
     has_table_privilege('service_role','public.whatsmedi_provider_queue_entries','UPDATE') THEN
    RAISE EXCEPTION 'Sensitive table boundary was widened';
  END IF;
  RAISE NOTICE 'PASS: protected RPC ACLs and sensitive table boundaries';
END;
$catalog$;
-- Synthetic JWT settings exist solely to exercise the existing service-boundary
-- check in the clean CI database. Never impersonate users or roles in live code.
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claims','{"role":"authenticated"}',true);
DO $wrong_claim$
BEGIN
  BEGIN
    PERFORM public.whatsmedi_provider_queue_checkin('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','ci-owner-denial');
    RAISE EXCEPTION 'Non-service claim unexpectedly accepted';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'Service boundary required' THEN RAISE; END IF;
  END;
  RAISE NOTICE 'PASS: non-service JWT claim denied';
END;
$wrong_claim$;
SELECT set_config('request.jwt.claim.role','service_role',true);
SELECT set_config('request.jwt.claims','{"role":"service_role"}',true);
DO $invalid_command$
BEGIN
  BEGIN
    PERFORM public.whatsmedi_provider_queue_checkin('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','');
    RAISE EXCEPTION 'Empty command key unexpectedly accepted';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM <> 'Command key required' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.whatsmedi_provider_queue_transition('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','UNSUPPORTED','ci-owner-denial');
    RAISE EXCEPTION 'Unknown state unexpectedly accepted';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM <> 'Unsupported queue transition' THEN RAISE; END IF;
  END;
  RAISE NOTICE 'PASS: invalid key and unknown state rejected';
END;
$invalid_command$;
-- Read-only transactions cannot acquire FOR UPDATE locks. The remaining
-- unknown-resource probes run in a separate rollback-only transaction.
ROLLBACK;
BEGIN;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role','service_role',true);
SELECT set_config('request.jwt.claims','{"role":"service_role"}',true);
DO $unknown_resource$
BEGIN
  BEGIN
    PERFORM public.whatsmedi_provider_queue_checkin('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','ci-owner-denial');
    RAISE EXCEPTION 'Unknown appointment unexpectedly accepted';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'Request outside provider account' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.whatsmedi_provider_queue_transition('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','CALLED','ci-owner-denial');
    RAISE EXCEPTION 'Unknown token unexpectedly accepted';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'Queue entry unavailable' THEN RAISE; END IF;
  END;
  RAISE NOTICE 'PASS: unknown request and token denied';
END;
$unknown_resource$;
ROLLBACK;
