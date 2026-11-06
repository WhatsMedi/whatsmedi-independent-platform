-- Keep Pharmacy operational records behind the canonical server boundary.
-- This mirrors the already-applied Preview Synthetic migration
-- 20261106065929_harden_pharmacy_preview_server_boundary.

alter table if exists public.whatsmedi_pharmacy_documents enable row level security;
alter table if exists public.whatsmedi_pharmacy_intake_requests enable row level security;
alter table if exists public.whatsmedi_pharmacy_requests enable row level security;
alter table if exists public.whatsmedi_value_events enable row level security;

revoke all privileges on table
  public.whatsmedi_pharmacy_documents,
  public.whatsmedi_pharmacy_intake_requests,
  public.whatsmedi_pharmacy_requests,
  public.whatsmedi_value_events
from anon, authenticated;

revoke execute on function public.whatsmedi_provider_activation(uuid, uuid, uuid, text, jsonb, boolean) from public, anon, authenticated;
revoke execute on function public.whatsmedi_provider_credential_register(uuid, uuid, uuid, text, text, text, integer, text) from public, anon, authenticated;
revoke execute on function public.whatsmedi_provider_credential_review(uuid, uuid, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.whatsmedi_provider_verification_decide(uuid, uuid, uuid, jsonb, text, text) from public, anon, authenticated;
revoke execute on function public.whatsmedi_operate_transaction(uuid, uuid, text, text, jsonb) from public, anon, authenticated;
