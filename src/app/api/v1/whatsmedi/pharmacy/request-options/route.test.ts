import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ principal: vi.fn(), rpc: vi.fn() }));

vi.mock('@/whatsmedi/pharmacy-bridge/authority', async (original) => ({
  ...(await original<typeof import('@/whatsmedi/pharmacy-bridge/authority')>()),
  principal: mocks.principal,
  rpc: mocks.rpc,
}));

import { BridgeError } from '@/whatsmedi/pharmacy-bridge/authority';
import { GET } from './route';

function database() {
  const bindingQuery = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    then: (resolve: (value: unknown) => unknown) => resolve({ data: [{ id: 'binding-authorised' }, { id: 'binding-denied' }], error: null }),
  };
  const catalogueQuery = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    gt: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue({ data: [{ catalogue_id: 'ITEM-ALLOWED', prescription_required: false }, { catalogue_id: 'ITEM-RX', prescription_required: true }], error: null }),
  };
  return { from: vi.fn((table: string) => table === 'wm_bridge_bindings' ? bindingQuery : catalogueQuery) };
}

describe('authenticated pharmacy request options', () => {
  beforeEach(() => {
    mocks.principal.mockResolvedValue({ p: { accountId: 'account', customerId: 'customer', personId: 'person' }, db: database() });
    mocks.rpc.mockImplementation(async (_db: unknown, _name: string, args: { p_binding: string }) => {
      if (args.p_binding === 'binding-denied') throw new BridgeError('binding_denied');
      return null;
    });
  });

  it('returns only bindings that pass the server-side account, provider and consent authority check', async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      bindings: [{ bindingId: 'binding-authorised' }],
      catalogue: [
        { catalogueId: 'ITEM-ALLOWED', prescriptionRequired: false },
        { catalogueId: 'ITEM-RX', prescriptionRequired: true },
      ],
    });
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
  });

  it('fails closed when the authenticated principal is unavailable', async () => {
    mocks.principal.mockRejectedValueOnce(new BridgeError('authentication_required', 401));
    const response = await GET();
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ ok: false, error: 'authentication_required' });
  });
});
