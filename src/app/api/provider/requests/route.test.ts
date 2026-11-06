import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  requireOperator: vi.fn(),
  providerInbox: vi.fn(),
  providerRequestAction: vi.fn(),
  publishGate5ProviderActionToSeeker: vi.fn(),
  resolveProviderExperience: vi.fn(),
}));

vi.mock('@/whatsmedi/operations/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/whatsmedi/operations/auth')>()),
  requireOperator: h.requireOperator,
}));
vi.mock('@/whatsmedi/carenetwork/service', () => ({
  providerInbox: h.providerInbox,
  providerRequestAction: h.providerRequestAction,
  PROVIDER_REQUEST_ACTIONS: ['ACCEPT', 'REJECT', 'REQUEST_CLARIFICATION', 'UPDATE_STATUS', 'COMPLETE'],
}));
vi.mock('@/whatsmedi/carenetwork/seeker-return-supabase', () => ({
  publishGate5ProviderActionToSeeker: h.publishGate5ProviderActionToSeeker,
}));
vi.mock('@/whatsmedi/provider-experience/service', () => ({
  resolveProviderExperience: h.resolveProviderExperience,
}));

import { GET, POST } from './route';
import { UnauthorizedError } from '@/lib/auth/account';
import { OperationalError } from '@/whatsmedi/operations/service';

const accountId = '10000000-0000-4000-8000-000000000001';
const providerId = '20000000-0000-4000-8000-000000000001';
const requestId = '30000000-0000-4000-8000-000000000001';
const actor = {
  db: { rpc: vi.fn() },
  authorization: { accountId, userId: '40000000-0000-4000-8000-000000000001', role: 'agent' },
};

function providerRequest(body: Record<string, unknown>, key = 'provider-decision-key') {
  return new Request('https://preview.whatsmedi.example/api/provider/requests', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'idempotency-key': key },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  h.requireOperator.mockResolvedValue(actor);
  h.resolveProviderExperience.mockResolvedValue({ providerId, providerType: 'IMAGING_CENTRE' });
  h.providerInbox.mockResolvedValue([]);
  h.providerRequestAction.mockResolvedValue({ requestId, state: 'accepted', version: 2 });
  h.publishGate5ProviderActionToSeeker.mockResolvedValue({});
});

describe('provider request HTTP connector', () => {
  it('derives the inbox provider from trusted workspace context, ignoring a query spoof', async () => {
    const response = await GET(
      new Request(
        'https://preview.whatsmedi.example/api/provider/requests?providerId=50000000-0000-4000-8000-000000000001'
      )
    );

    expect(response.status).toBe(200);
    expect(h.providerInbox).toHaveBeenCalledWith(actor.db, actor.authorization, providerId);
  });

  it('records an idempotent Accept only after resolving the server-derived provider', async () => {
    const response = await POST(
      providerRequest({
        accountId,
        requestId,
        version: 1,
        state: 'accepted',
        evidence: 'SYNTHETIC provider acceptance',
      })
    );

    expect(response.status).toBe(200);
    expect(h.resolveProviderExperience).toHaveBeenCalledWith(actor.db, actor.authorization);
    expect(h.providerRequestAction).toHaveBeenCalledWith(actor.db, actor.authorization, {
      requestId,
      version: 1,
      action: 'ACCEPT',
      evidence: 'SYNTHETIC provider acceptance',
      payload: {},
      key: 'provider-decision-key',
    });
    expect(h.publishGate5ProviderActionToSeeker).toHaveBeenCalledWith(actor.db, {
      requestId,
      state: 'accepted',
      version: 2,
    });
  });

  it('returns retryable storage failure after the authority RPC if the seeker return cannot be recorded', async () => {
    h.publishGate5ProviderActionToSeeker.mockRejectedValueOnce(
      new OperationalError('Operational storage unavailable', 'P0001')
    );

    const response = await POST(
      providerRequest({ requestId, version: 1, state: 'accepted', evidence: 'SYNTHETIC acceptance' })
    );

    expect(response.status).toBe(500);
    expect(h.providerRequestAction).toHaveBeenCalledTimes(1);
    expect(h.publishGate5ProviderActionToSeeker).toHaveBeenCalledTimes(1);
  });

  it('allows only the structured clarification/status/completion action shapes for a permitted category', async () => {
    h.providerRequestAction
      .mockResolvedValueOnce({ requestId, state: 'reserved', version: 2 })
      .mockResolvedValueOnce({ requestId, state: 'failed', version: 3 })
      .mockResolvedValueOnce({ requestId, state: 'completed', version: 4 });

    expect(
      (
        await POST(
          providerRequest({
            requestId,
            version: 1,
            action: 'REQUEST_CLARIFICATION',
            clarification: { question: 'Please confirm the synthetic slot.' },
            evidence: 'SYNTHETIC clarification evidence',
          })
        )
      ).status
    ).toBe(200);
    expect(h.providerRequestAction).toHaveBeenLastCalledWith(
      actor.db,
      actor.authorization,
      expect.objectContaining({
        action: 'REQUEST_CLARIFICATION',
        payload: { question: 'Please confirm the synthetic slot.' },
      })
    );

    expect(
      (
        await POST(
          providerRequest({
            requestId,
            version: 2,
            action: 'UPDATE_STATUS',
            status: 'FAILED',
            evidence: 'SYNTHETIC status evidence',
          })
        )
      ).status
    ).toBe(200);
    expect(h.providerRequestAction).toHaveBeenLastCalledWith(
      actor.db,
      actor.authorization,
      expect.objectContaining({ action: 'UPDATE_STATUS', payload: { status: 'failed' } })
    );

    expect(
      (
        await POST(
          providerRequest({
            requestId,
            version: 3,
            action: 'COMPLETE',
            evidence: 'SYNTHETIC completion evidence',
          })
        )
      ).status
    ).toBe(200);
    expect(h.providerRequestAction).toHaveBeenLastCalledWith(
      actor.db,
      actor.authorization,
      expect.objectContaining({ action: 'COMPLETE', payload: {} })
    );
  });

  it('denies API keys and client-supplied category authority before the database boundary', async () => {
    const apiKey = await POST(
      new Request('https://preview.whatsmedi.example/api/provider/requests', {
        method: 'POST',
        headers: {
          authorization: 'Bearer synthetic',
          'content-type': 'application/json',
          'idempotency-key': 'provider-decision-key',
        },
        body: JSON.stringify({ requestId, version: 1, state: 'accepted', evidence: 'SYNTHETIC' }),
      })
    );
    expect(apiKey.status).toBe(403);
    expect(h.requireOperator).not.toHaveBeenCalled();

    const blocked = await POST(
      providerRequest({
        requestId,
        version: 1,
        action: 'COMPLETE',
        evidence: 'SYNTHETIC',
        providerType: 'DOCTOR',
      })
    );
    expect(blocked.status).toBe(400);
    expect(h.providerRequestAction).not.toHaveBeenCalled();
  });

  it('denies an authenticated account member without a current provider identity', async () => {
    h.resolveProviderExperience.mockResolvedValueOnce({ providerId: null, providerType: 'IMAGING_CENTRE' });

    const response = await POST(
      providerRequest({ requestId, version: 1, state: 'rejected', evidence: 'SYNTHETIC unavailable' })
    );

    expect(response.status).toBe(403);
    expect(h.providerRequestAction).not.toHaveBeenCalled();
  });

  it.each([
    [{ requestId, version: 1, action: 'NOT_GOVERNED', evidence: 'no' }, 'unsupported action'],
    [{ requestId, version: 1, state: 'accepted', evidence: 'yes', providerId }, 'client provider id'],
    [{ requestId: 'not-a-uuid', version: 1, state: 'accepted', evidence: 'yes' }, 'malformed request id'],
    [{ requestId, version: 0, state: 'accepted', evidence: 'yes' }, 'malformed version'],
    [{ requestId, version: 1, state: 'rejected', evidence: '   ' }, 'empty evidence'],
  ])('fails closed before RPC for %s', async (body, reason) => {
    void reason;
    const response = await POST(providerRequest(body));

    expect(response.status).toBe(400);
    expect(h.providerRequestAction).not.toHaveBeenCalled();
  });

  it('requires an idempotency key before any provider decision RPC', async () => {
    const response = await POST(
      providerRequest(
        { requestId, version: 1, state: 'rejected', evidence: 'SYNTHETIC unavailable' },
        ''
      )
    );

    expect(response.status).toBe(400);
    expect(h.providerRequestAction).not.toHaveBeenCalled();
  });

  it('rejects a client-supplied foreign account and an unauthenticated actor', async () => {
    const foreign = await POST(
      providerRequest({
        accountId: '50000000-0000-4000-8000-000000000001',
        requestId,
        version: 1,
        state: 'rejected',
        evidence: 'SYNTHETIC unavailable',
      })
    );
    expect(foreign.status).toBe(403);
    expect(h.providerRequestAction).not.toHaveBeenCalled();

    const malformed = await POST(
      providerRequest({
        accountId: 'not-a-uuid',
        requestId,
        version: 1,
        state: 'rejected',
        evidence: 'SYNTHETIC unavailable',
      })
    );
    expect(malformed.status).toBe(400);
    expect(h.providerRequestAction).not.toHaveBeenCalled();

    h.requireOperator.mockRejectedValueOnce(
      new UnauthorizedError('Authenticated actor required')
    );
    const unauthenticated = await POST(
      providerRequest({ requestId, version: 1, state: 'rejected', evidence: 'no' })
    );
    expect(unauthenticated.status).toBe(401);
    expect(h.providerRequestAction).not.toHaveBeenCalled();
  });

  it('propagates a server-side ownership denial without trusting the caller', async () => {
    h.providerRequestAction.mockRejectedValueOnce(
      new OperationalError('Provider ownership required', '42501')
    );

    const response = await POST(
      providerRequest({ requestId, version: 1, state: 'rejected', evidence: 'SYNTHETIC unavailable' })
    );

    expect(response.status).toBe(403);
  });
});
