-- REVIEW CANDIDATE ONLY. Not in supabase/migrations. Do not run in production.
-- Validate against a disposable clone, review grants, then generate a migration
-- with the Supabase CLI. Existing accounts, profiles and policies stay unchanged.
BEGIN;
CREATE SCHEMA whatsmedi_workspace_private;
REVOKE ALL ON SCHEMA whatsmedi_workspace_private FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE whatsmedi_workspace_private.memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  role text NOT NULL CHECK (role IN (
    'seeker','pharmacy_owner','pharmacist','pharmacy_staff',
    'fulfilment_partner','growth_partner','support','compliance',
    'finance','admin','super_admin','management'
  )),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','suspended','revoked')),
  approval_ref text CHECK (approval_ref IS NULL OR length(btrim(approval_ref)) > 0),
  approved_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  approved_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, account_id, role),
  CHECK (status <> 'active' OR (approval_ref IS NOT NULL AND approved_by IS NOT NULL AND approved_at IS NOT NULL AND revoked_at IS NULL)),
  CHECK ((status = 'revoked') = (revoked_at IS NOT NULL)),
  CHECK (expires_at IS NULL OR expires_at > created_at),
  CHECK (approved_by IS NULL OR approved_by <> user_id)
);
CREATE INDEX workspace_memberships_account_status_idx
  ON whatsmedi_workspace_private.memberships (account_id, status);
ALTER TABLE whatsmedi_workspace_private.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsmedi_workspace_private.memberships FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE whatsmedi_workspace_private.memberships FROM PUBLIC, anon, authenticated, service_role;

-- No grants or policies enabling access yet. No automatic migration/backfill
-- of CRM owners into professional roles. No client-supplied role authority.
-- The future server repository and governed grant/revoke service require
-- separate review, auditable transitions and explicit grants.
COMMENT ON TABLE whatsmedi_workspace_private.memberships IS
  'Proposed isolated human workspace membership inventory; not runtime authority.';
COMMIT;
