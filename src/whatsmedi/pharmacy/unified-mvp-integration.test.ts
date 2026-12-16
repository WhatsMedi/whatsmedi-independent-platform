import { describe, expect, it } from 'vitest';
import { resolveWorkspaceLogin, type WorkspaceLoginPort } from './unified-workspace-login';
import type { WorkspaceMembership } from './unified-workspace-selection';
import { buildWorkspaceDashboard } from './unified-dashboard-model';
import { proposePharmacyCommand } from './unified-whatsapp-command-proposal';
import { counterQrPayload } from './counter-qr-payload';
import { previewStockCsv } from './stock-connect-import';
import { buildPharmacyControlTower } from './control-tower-model';

const userId = '00000000-0000-4000-8000-000000000001';
const accountId = '00000000-0000-4000-8000-000000000002';
const otherAccount = '00000000-0000-4000-8000-000000000003';
const ownerId = '00000000-0000-4000-8000-000000000004';
const adminId = '00000000-0000-4000-8000-000000000005';
const now = 1800000000000;
const owner: WorkspaceMembership = { id: ownerId, userId, accountId, role: 'pharmacy_owner', status: 'active', expiresAt: null };
const admin: WorkspaceMembership = { id: adminId, userId, accountId, role: 'admin', status: 'active', expiresAt: null };
const port = (rows: readonly WorkspaceMembership[], assurance: 'aal1' | 'aal2' = 'aal2'): WorkspaceLoginPort => ({
  verifySession: async () => ({ userId, assurance, expiresAt: now + 60000 }),
  loadMemberships: async () => rows,
});

describe('pharmacy unified offline integration — no network or production activation', () => {
  it('uses a fresh membership selection for dashboard and trilingual command routing', async () => {
    const selected = await resolveWorkspaceLogin(port([owner, admin]), ownerId, () => now);
    expect(selected).toMatchObject({ state: 'selected', workspace: { role: 'pharmacy_owner', accountId } });
    expect(buildWorkspaceDashboard(selected)).toMatchObject({ state: 'preview', tiles: expect.arrayContaining([{ id: 'stock.import', label: 'Import stock', availability: 'not_connected' }]) });
    for (const command of ['import stock', 'स्टॉक फाइल अपलोड करें', 'stock file upload karo'])
      expect(proposePharmacyCommand(command, selected)).toMatchObject({ outcome: 'candidate', capability: 'stock.import', surface: 'secure_handoff_candidate', execution: 'NO_ACTION', delivery: 'NO_SEND' });
    expect(proposePharmacyCommand('verify licence', selected).outcome).toBe('role_denied');
    expect(proposePharmacyCommand('order medicine', selected).outcome).toBe('blocked');
  });

  it('keeps MFA, role switching and revocation consistent across channels', async () => {
    const mfa = await resolveWorkspaceLogin(port([owner], 'aal1'), ownerId, () => now);
    expect(mfa.state).toBe('step_up_required');
    expect(buildWorkspaceDashboard(mfa).state).toBe('unavailable');
    expect(proposePharmacyCommand('generate qr', mfa).outcome).toBe('authentication_required');
    const revoked = await resolveWorkspaceLogin(port([{ ...owner, status: 'revoked' }, admin]), ownerId, () => now);
    expect(revoked.state).toBe('selection_denied');
    expect(proposePharmacyCommand('publish website', revoked).outcome).toBe('authentication_required');
    const switched = await resolveWorkspaceLogin(port([owner, admin]), adminId, () => now);
    expect(buildPharmacyControlTower(switched, [], now)).toMatchObject({ state: 'preview', unknown: 8, releaseAuthorized: false });
    expect(buildPharmacyControlTower(switched, [{ accountId: otherAccount, module: 'registration', status: 'verified', observedAt: now }], now).state).toBe('unavailable');
    expect(proposePharmacyCommand('publish website', switched).outcome).toBe('role_denied');
  });

  it('does not convert a valid stock preview or approved identity into public release', async () => {
    const selected = await resolveWorkspaceLogin(port([owner]), ownerId, () => now);
    expect(proposePharmacyCommand('import stock', selected).execution).toBe('NO_ACTION');
    expect(previewStockCsv('sku,medicine_name,pack_size,quantity,mrp_inr,price_inr\nDEMO-1,Synthetic,10,0,100,90')).toMatchObject({ state: 'preview', writeAuthorized: false });
    expect(counterQrPayload({ pharmacyId: accountId, qrId: ownerId, slug: 'synthetic', verification: 'verified', credentialsCurrent: true, publication: null })).toEqual({ state: 'blocked', reason: 'publication_required' });
    expect(buildPharmacyControlTower(selected, [], now).state).toBe('unavailable');
  });
});
