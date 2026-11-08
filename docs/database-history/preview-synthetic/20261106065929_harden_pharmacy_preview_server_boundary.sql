
-- Pharmacy E2E preview security hardening.
-- Canonical API/server boundary only: direct client access is intentionally denied.

revoke all privileges on table public.whatsmedi_pharmacy_documents from anon, authenticated;
revoke all privileges on table public.whatsmedi_pharmacy_intake_requests from anon, authenticated;
revoke all privileges on table public.whatsmedi_pharmacy_requests from anon, authenticated;
revoke all privileges on table public.whatsmedi_value_events from anon, authenticated;

grant select, insert, update, delete on table public.whatsmedi_pharmacy_documents to service_role;
grant select, insert, update, delete on table public.whatsmedi_pharmacy_intake_requests to service_role;
grant select, insert, update, delete on table public.whatsmedi_pharmacy_requests to service_role;
grant select, insert, update, delete on table public.whatsmedi_value_events to service_role;

revoke all on function public.whatsmedi_provider_activation(uuid, uuid, uuid, text, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.whatsmedi_provider_credential_register(uuid, uuid, uuid, text, text, text, integer, text) from public, anon, authenticated;
revoke all on function public.whatsmedi_provider_credential_review(uuid, uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.whatsmedi_provider_verification_decide(uuid, uuid, uuid, jsonb, text, text) from public, anon, authenticated;
revoke all on function public.whatsmedi_operate_transaction(uuid, uuid, text, text, jsonb) from public, anon, authenticated;

grant execute on function public.whatsmedi_provider_activation(uuid, uuid, uuid, text, jsonb, boolean) to service_role;
grant execute on function public.whatsmedi_provider_credential_register(uuid, uuid, uuid, text, text, text, integer, text) to service_role;
grant execute on function public.whatsmedi_provider_credential_review(uuid, uuid, uuid, text, text) to service_role;
grant execute on function public.whatsmedi_provider_verification_decide(uuid, uuid, uuid, jsonb, text, text) to service_role;
grant execute on function public.whatsmedi_operate_transaction(uuid, uuid, text, text, jsonb) to service_role;

