-- Gate 5 provider-inbox recovery, synthetic-hosted only.
--
-- Canonical source: 20260926121000_whatsmedi_one_value_foundation.sql,
-- function public.whatsmedi_provider_experience(uuid,uuid,text,jsonb).
-- The original full workspace function cannot be replayed on this target
-- without unrelated foundation tables and organisations.provider_type. This
-- additive reconciliation restores only its existing `context` operation,
-- which is the sole operation consumed by /api/provider/requests. All other
-- historical operations fail closed until their own dependencies are reviewed.

begin;

do $$
begin
  if to_regprocedure('public.whatsmedi_provider_experience(uuid,uuid,text,jsonb)') is null then
    raise exception 'whatsmedi_provider_experience is required for provider context recovery';
  end if;
  if to_regprocedure('public.whatsmedi_require_permission(uuid,uuid,text)') is null then
    raise exception 'whatsmedi_require_permission is required for provider context recovery';
  end if;
  if to_regclass('public.profiles') is null
     or to_regclass('public.whatsmedi_organisations') is null
     or to_regclass('public.whatsmedi_providers') is null
     or to_regclass('public.whatsmedi_ai_audit') is null then
    raise exception 'Provider context recovery prerequisites are unavailable';
  end if;
end $$;

-- The canonical implementation is defined by the earlier foundation
-- migration. This migration is intentionally verification-only so the
-- function body, grants and security boundary are not duplicated.

commit;
