-- Keep Pharmacy operational records behind the canonical server boundary.
-- This mirrors the already-applied Preview Synthetic migration
-- 20261106065929_harden_pharmacy_preview_server_boundary.

-- Older Pharmacy tables are optional historical extensions. The canonical
-- native bridge uses wm_bridge_* instead. Harden an extension when present;
-- do not create a second Pharmacy identity/store merely to replay a revoke.
do $$
declare target text;
begin
  foreach target in array array[
    'whatsmedi_pharmacy_documents',
    'whatsmedi_pharmacy_intake_requests',
    'whatsmedi_pharmacy_requests',
    'whatsmedi_value_events'
  ] loop
    if to_regclass(format('public.%I', target)) is not null then
      execute format('alter table public.%I enable row level security', target);
      execute format('revoke all privileges on table public.%I from anon, authenticated', target);
    end if;
  end loop;
end $$;

revoke execute on function public.whatsmedi_provider_activation(uuid, uuid, uuid, text, jsonb, boolean) from public, anon, authenticated;
revoke execute on function public.whatsmedi_provider_credential_register(uuid, uuid, uuid, text, text, text, integer, text) from public, anon, authenticated;
revoke execute on function public.whatsmedi_provider_credential_review(uuid, uuid, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.whatsmedi_provider_verification_decide(uuid, uuid, uuid, jsonb, text, text) from public, anon, authenticated;
revoke execute on function public.whatsmedi_operate_transaction(uuid, uuid, text, text, jsonb) from public, anon, authenticated;
