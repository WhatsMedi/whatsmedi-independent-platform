-- Reconcile legacy Preview Synthetic bridge rows with the canonical Pharmacy
-- transport contract. Existing rows remain intact; no secret material is stored.
alter table public.wm_bridge_bindings
  add column if not exists branch_id text,
  add column if not exists issuer text,
  add column if not exists waba_id text,
  add column if not exists phone_number_id text,
  add column if not exists secret_ref text;

-- Fresh canonical installs already have the stricter NOT NULL constraint from
-- bridge_authority_outbox. Preserve it; only add this compatibility check to
-- the older Preview shape that lacks it.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.wm_bridge_bindings'::regclass
      and conname = 'wm_bridge_bindings_secret_ref_check'
  ) then
    alter table public.wm_bridge_bindings
      add constraint wm_bridge_bindings_secret_ref_check
      check (secret_ref is null or secret_ref ~ '^WHATSMEDI_BRIDGE_KEY_[A-Z0-9_]+$');
  end if;
end $$;

create unique index if not exists wm_bridge_bindings_transport_unique
  on public.wm_bridge_bindings (issuer, waba_id, phone_number_id)
  where issuer is not null and waba_id is not null and phone_number_id is not null;

comment on column public.wm_bridge_bindings.secret_ref is
  'Server-side environment variable name only; never secret material.';
