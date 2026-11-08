import { beforeEach, expect, it, vi } from 'vitest';
import { authorizeAccountAccess } from '../operations/account-authorization';
import { readOperationalHealthMap } from './operational-health-map';
import { DEFAULT_HEALTHMAP_GATES, HEALTHMAP_CAPABILITIES, canExposeHealthMapCapability } from './health-map-capabilities';

const accountId = '00000000-0000-4000-8000-000000000001';
const userId = '00000000-0000-4000-8000-000000000002';
const snapshot = () => ({ accountId, privacyMode: 'aggregate_only', containsPersonIds: false,
  supply: [{ location: 'GREATER_NOIDA_WEST', capability: 'hba1c', deliveryMode: 'remote', providerCount: 2, activeServiceCount: 3, personId: 'must-not-leak' }],
  providerRequestStates: [{ state: 'reserved', count: 1 }], healthEventTypes: [{ eventType: 'recorded', count: 4 }],
  freshness: { latestHealthEventAt: null, latestProviderRequestAt: null }, generatedAt: '2026-11-08T00:00:00Z', personIds: ['must-not-leak'] });
const rpc = vi.fn();
const db = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { account_id: accountId, account_role: 'owner' }, error: null }) }) }) }), rpc };
const client = db as never;
beforeEach(() => { rpc.mockResolvedValue({ data: snapshot(), error: null }); });
const actor = () => authorizeAccountAccess(client, { userId, requestedAccountId: accountId });

it('uses the existing projection with authoritative actor/account and strips unknown fields', async () => {
  const view = await readOperationalHealthMap(client, await actor());
  expect(rpc).toHaveBeenCalledWith('whatsmedi_healthmap_operational_snapshot', { p_account: accountId, p_actor: userId });
  expect(view.eventCount).toBe(4);
  expect(JSON.stringify(view)).not.toContain('must-not-leak');
  expect(JSON.stringify(view)).not.toContain(accountId);
});
it('rejects forged authorization before executing the privileged RPC', async () => {
  rpc.mockClear();
  await expect(readOperationalHealthMap(client, { accountId, userId, role: 'owner' })).rejects.toThrow('authorization');
  expect(rpc).not.toHaveBeenCalled();
});
it.each(['foreign-account', 'person-data', 'invalid-count', 'no-data'])('fails closed for %s responses', async scenario => {
  const data = snapshot();
  if (scenario === 'foreign-account') data.accountId = 'another';
  if (scenario === 'person-data') data.containsPersonIds = true;
  if (scenario === 'invalid-count') data.supply[0].providerCount = -1;
  rpc.mockResolvedValue({ data: scenario === 'no-data' ? null : data, error: null });
  await expect(readOperationalHealthMap(client, await actor())).rejects.toThrow('unavailable');
});
it('does not turn storage failure into an empty map', async () => {
  rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' } });
  await expect(readOperationalHealthMap(client, await actor())).rejects.toThrow('unavailable');
});
it('preserves the recovered twenty-capability catalogue without enabling public analytics', () => {
  expect(new Set(HEALTHMAP_CAPABILITIES).size).toBe(20);
  expect(DEFAULT_HEALTHMAP_GATES.every(gate => !canExposeHealthMapCapability(gate, 'public'))).toBe(true);
});
