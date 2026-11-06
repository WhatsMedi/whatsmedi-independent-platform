-- WhatsMedi-owned identity/contact mapping boundary.
-- This is additive: historical bridge rows are preserved and are not read by
-- the independent runtime. No legacy contact system or schema foreign key is used.

CREATE TABLE IF NOT EXISTS public.whatsmedi_contact_mappings (
  id UUID PRIMARY KEY DEFAULT extensions.uuid_generate_v4(),
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  external_contact_id TEXT NOT NULL,
  person_id UUID NOT NULL REFERENCES public.whatsmedi_persons(id) ON DELETE RESTRICT,
  whatsapp_identity_id UUID NOT NULL REFERENCES public.whatsmedi_whatsapp_identities(id) ON DELETE CASCADE,
  consent_version TEXT,
  consented_at TIMESTAMPTZ,
  provenance JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (account_id, external_contact_id),
  UNIQUE (account_id, whatsapp_identity_id)
);

CREATE INDEX IF NOT EXISTS idx_whatsmedi_owned_mapping_person
  ON public.whatsmedi_contact_mappings(account_id, person_id);

DROP TRIGGER IF EXISTS set_updated_at ON public.whatsmedi_contact_mappings;
CREATE TRIGGER set_updated_at
BEFORE UPDATE ON public.whatsmedi_contact_mappings
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.whatsmedi_contact_mappings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.whatsmedi_contact_mappings FROM anon, authenticated;
GRANT ALL ON TABLE public.whatsmedi_contact_mappings TO service_role;

COMMENT ON TABLE public.whatsmedi_contact_mappings IS
  'WhatsMedi-owned account contact mapping. external_contact_id is an opaque channel identifier and has no legacy runtime dependency.';

-- Existing account-scoped identity rows are made visible to the owned action
-- boundary before it is used. This is deliberately additive: it neither
-- deletes nor authorizes a legacy row, and the owned table remains the only
-- table consulted by governed action execution.
INSERT INTO public.whatsmedi_contact_mappings (
  account_id, external_contact_id, person_id, whatsapp_identity_id,
  created_at, updated_at
)
SELECT
  account_id, wacrm_contact_id::text, person_id, whatsapp_identity_id,
  created_at, updated_at
FROM public.whatsmedi_wacrm_contact_mappings
ON CONFLICT DO NOTHING;

-- New resolution rows are mirrored transactionally into the owned boundary.
-- The trigger is SECURITY INVOKER and has no public execution grant, so it
-- cannot elevate a caller or become an application-facing RPC.
CREATE OR REPLACE FUNCTION public.sync_whatsmedi_owned_contact_mapping()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  INSERT INTO public.whatsmedi_contact_mappings (
    account_id, external_contact_id, person_id, whatsapp_identity_id,
    created_at, updated_at
  ) VALUES (
    NEW.account_id, NEW.wacrm_contact_id::text, NEW.person_id,
    NEW.whatsapp_identity_id, NEW.created_at, NEW.updated_at
  ) ON CONFLICT (account_id, external_contact_id) DO UPDATE
    SET person_id = EXCLUDED.person_id,
        whatsapp_identity_id = EXCLUDED.whatsapp_identity_id,
        updated_at = EXCLUDED.updated_at;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_whatsmedi_owned_contact_mapping() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS sync_whatsmedi_owned_contact_mapping ON public.whatsmedi_wacrm_contact_mappings;
CREATE TRIGGER sync_whatsmedi_owned_contact_mapping
AFTER INSERT OR UPDATE OF account_id, wacrm_contact_id, person_id, whatsapp_identity_id
ON public.whatsmedi_wacrm_contact_mappings
FOR EACH ROW EXECUTE FUNCTION public.sync_whatsmedi_owned_contact_mapping();
