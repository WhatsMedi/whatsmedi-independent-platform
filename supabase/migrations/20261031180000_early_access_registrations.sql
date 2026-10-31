-- 20261031180000_early_access_registrations.sql
-- D1 isolated Early Access contract. Do not apply to production.
CREATE TABLE IF NOT EXISTS early_access_registrations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  audience TEXT NOT NULL CHECK (audience IN ('seeker','clinician','provider_organization','developer_partner')),
  full_name TEXT NOT NULL CHECK (char_length(full_name) BETWEEN 1 AND 120),
  email_normalized TEXT NOT NULL CHECK (char_length(email_normalized) <= 254),
  organization_name TEXT,
  organization_type TEXT,
  professional_role TEXT,
  contact_role TEXT,
  partner_type TEXT,
  privacy_notice_version TEXT NOT NULL,
  necessary_processing_accepted BOOLEAN NOT NULL DEFAULT TRUE,
  marketing_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
  consented_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source_channel TEXT NOT NULL DEFAULT 'public_web_early_access',
  idempotency_key TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  correlation_id UUID NOT NULL DEFAULT uuid_generate_v4(),
  status TEXT NOT NULL DEFAULT 'recorded' CHECK (status IN ('recorded','acknowledged','contacted','withdrawn','deleted','failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (account_id, idempotency_key),
  UNIQUE (account_id, audience, email_normalized)
);
CREATE TABLE IF NOT EXISTS early_access_registration_audit (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  registration_id UUID NOT NULL REFERENCES early_access_registrations(id) ON DELETE RESTRICT,
  event_type TEXT NOT NULL CHECK (event_type IN ('recorded','status_changed','withdrawn','deleted')),
  audience TEXT NOT NULL,
  privacy_notice_version TEXT NOT NULL,
  correlation_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (registration_id, event_type, correlation_id)
);
ALTER TABLE early_access_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE early_access_registration_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE early_access_registrations FROM anon, authenticated;
REVOKE ALL ON TABLE early_access_registration_audit FROM anon, authenticated;
GRANT ALL ON TABLE early_access_registrations, early_access_registration_audit TO service_role;
CREATE OR REPLACE FUNCTION early_access_record_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO early_access_registration_audit (registration_id,event_type,audience,privacy_notice_version,correlation_id)
  VALUES (NEW.id,'recorded',NEW.audience,NEW.privacy_notice_version,NEW.correlation_id);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION early_access_record_audit() FROM PUBLIC;
DROP TRIGGER IF EXISTS early_access_registration_audit_trigger ON early_access_registrations;
CREATE TRIGGER early_access_registration_audit_trigger AFTER INSERT ON early_access_registrations FOR EACH ROW EXECUTE FUNCTION early_access_record_audit();
