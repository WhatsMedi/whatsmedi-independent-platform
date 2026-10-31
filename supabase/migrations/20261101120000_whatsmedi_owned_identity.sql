-- WhatsMedi-owned identity/contact mapping boundary.
-- This is additive: historical bridge rows are preserved and are not read by
-- the independent runtime. No WACRM contact or schema foreign key is used.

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
  'WhatsMedi-owned account contact mapping. external_contact_id is an opaque channel identifier and has no WACRM dependency.';
