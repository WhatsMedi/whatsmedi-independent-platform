import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { authorizeAccountAccess } from '@/whatsmedi/operations/account-authorization';

const mocks = vi.hoisted(() => ({
  operator: vi.fn(), status: vi.fn(), pause: vi.fn(), rpc: vi.fn(),
}));
vi.mock('@/whatsmedi/operations/auth', async original => ({
  ...(await original<typeof import('@/whatsmedi/operations/auth')>()),
  requireOperator: mocks.operator,
}));
vi.mock('@/whatsmedi/operations/provider-activation', async original => ({
  ...(await original<typeof import('@/whatsmedi/operations/provider-activation')>()),
  providerActivationStatus: mocks.status,
  setProviderPaused: mocks.pause,
}));
import { GET, POST } from './route';

const accountId = '00000000-0000-4000-8000-000000000001';
const userId = '00000000-0000-4000-8000-000000000002';
const providerId = '00000000-0000-4000-8000-000000000003';
const origin = 'https://partner.whatsmedi.com';
const settings = { enabledServices: ['local_presence'], businessHours: '09:00-18:00', profileSummary: 'Synthetic pharmacy' };
const profile = {
  provider_id: providerId, provider_type: 'PHARMACY', private_presence_path: '/provider/' + providerId,
  verification_status: 'verified', lifecycle_state: 'pending_review',
  public_listing_enabled: false, regulated_services_enabled: false,
};
const request = (authorization?: string) => new Request(origin + '/api/pharmacy/digital-growth', {
  method: 'POST',
  headers: { origin, 'Content-Type': 'application/json', 'idempotency-key': 'synthetic-save-1',
    ...(authorization ? { authorization } : {}) },
  body: JSON.stringify({ action: 'configure', settings }),
});

describe('private pharmacy settings route release boundary', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.stubEnv('WHATSMEDI_DIGITAL_GROWTH_ORIGIN', origin);
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('WHATSMEDI_PHARMACY_SETTINGS_PERSISTENCE', '');
    const db = {
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({
        data: { account_id: accountId, account_role: 'owner' }, error: null,
      }) }) }) }),
      rpc: mocks.rpc,
    } as unknown as SupabaseClient;
    const authorization = await authorizeAccountAccess(db, { userId, minimumRole: 'agent' });
    mocks.operator.mockResolvedValue({ db, authorization });
    mocks.status.mockResolvedValue(profile);
    mocks.rpc.mockResolvedValue({ data: { settings }, error: null });
  });
  afterEach(() => vi.unstubAllEnvs());

  it('does not call persistence by default, in production, or via a CRM API key', async () => {
    expect((await POST(request())).status).toBe(503);
    vi.stubEnv('WHATSMEDI_PHARMACY_SETTINGS_PERSISTENCE', 'approved');
    vi.stubEnv('VERCEL_ENV', 'production');
    expect((await POST(request())).status).toBe(503);
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect((await POST(request('Bearer synthetic-key'))).status).toBe(503);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('uses the real adapter in an approved preview and reads settings back without public activation', async () => {
    vi.stubEnv('WHATSMEDI_PHARMACY_SETTINGS_PERSISTENCE', 'approved');
    const save = await POST(request());
    expect(save.status).toBe(200);
    expect(await save.json()).toMatchObject({ data: { settings, publicListingEnabled: false, regulatedServicesEnabled: false } });
    expect(mocks.rpc).toHaveBeenCalledWith('whatsmedi_pharmacy_growth_settings_op', {
      p_account: accountId, p_actor: userId, p_provider: providerId, p_key: 'synthetic-save-1', p_settings: settings,
    });
    const read = await GET(new Request(origin + '/api/pharmacy/digital-growth'));
    expect(read.status).toBe(200);
    expect(await read.json()).toMatchObject({ data: { settings, storefrontPreview: { state: 'private_preview' } } });
    expect(mocks.rpc).toHaveBeenLastCalledWith('whatsmedi_pharmacy_growth_settings_op', {
      p_account: accountId, p_actor: userId, p_provider: providerId, p_key: 'read', p_settings: null,
    });
  });

  it('keeps unverified pharmacies unable to save and missing migrations unavailable', async () => {
    vi.stubEnv('WHATSMEDI_PHARMACY_SETTINGS_PERSISTENCE', 'approved');
    mocks.status.mockResolvedValueOnce({ ...profile, verification_status: 'pending_review' });
    expect((await POST(request())).status).toBe(403);
    expect(mocks.rpc).not.toHaveBeenCalled();
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202', message: 'Missing RPC' } });
    expect((await POST(request())).status).toBe(503);
  });
});
