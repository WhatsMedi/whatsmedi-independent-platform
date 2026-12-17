-- Restrict the release-gate configuration and legacy identity helper to trusted server roles.
alter table public.whatsmedi_release_gate_definitions enable row level security;
alter table public.whatsmedi_release_gate_definitions force row level security;
revoke all privileges on table public.whatsmedi_release_gate_definitions from public, anon, authenticated;
-- Preserve service_role privileges and existing server RPCs.
revoke execute on function public.wm_bridge_customer_person(uuid,uuid) from public, anon, authenticated;
grant execute on function public.wm_bridge_customer_person(uuid,uuid) to service_role;
-- Existing credential tables have RLS enabled and no client policies; remove redundant client grants.
revoke all privileges on table public.whatsmedi_provider_credentials, public.whatsmedi_provider_credential_documents from public, anon, authenticated;