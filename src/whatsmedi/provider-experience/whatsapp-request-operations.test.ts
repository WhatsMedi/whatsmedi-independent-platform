import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountAuthorization } from '../operations/account-authorization';

const h = vi.hoisted(() => ({
  resolveProviderExperience: vi.fn(),
  providerInbox: vi.fn(),
  providerDecision: vi.fn(),
  publishGate5ProviderDecisionToSeeker: vi.fn(),
}));
vi.mock('./service', () => ({ resolveProviderExperience: h.resolveProviderExperience }));
vi.mock('../carenetwork/service', () => ({
  providerInbox: h.providerInbox,
  providerDecision: h.providerDecision,
}));
vi.mock('../carenetwork/seeker-return-supabase', () => ({
  publishGate5ProviderDecisionToSeeker: h.publishGate5ProviderDecisionToSeeker,
}));

import { ProviderWhatsAppRequestOperations } from './whatsapp-request-operations';

const actor = {
  accountId: '10000000-0000-4000-8000-000000000001',
  userId: '20000000-0000-4000-8000-000000000001',
  role: 'agent',
} as AccountAuthorization;
const controls = [{
  providerType: 'PHARMACY' as const, geography: 'IN-UTTARAKHAND', prepared: true,
  categoryEnabled: true, onboardingEnabled: true, requestMatchingEnabled: true,
  transactionActionEnabled: true, whatsappWorkflowEnabled: true,
}];
const service = () => new ProviderWhatsAppRequestOperations({} as never, {
  geography: 'IN-UTTARAKHAND', whatsappChannelAvailable: true, controls,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.resolveProviderExperience.mockResolvedValue({ providerId: '30000000-0000-4000-8000-000000000001', providerType: 'PHARMACY' });
  h.providerInbox.mockResolvedValue([{ requestId: '40000000-0000-4000-8000-000000000001', state: 'reserved', version: 1 }]);
  h.providerDecision.mockResolvedValue({ requestId: '40000000-0000-4000-8000-000000000001', state: 'accepted', version: 2 });
  h.publishGate5ProviderDecisionToSeeker.mockResolvedValue({});
});

describe('provider WhatsApp request operations', () => {
  it('derives the provider from server context before reading the inbox or deciding a request', async () => {
    await expect(service().viewRequests(actor)).resolves.toEqual([{ requestId: '40000000-0000-4000-8000-000000000001', state: 'reserved', version: 1 }]);
    await expect(service().decideRequest(actor, {
      requestId: '40000000-0000-4000-8000-000000000001', state: 'accepted', version: 1,
      evidence: 'SYNTHETIC availability confirmed', idempotencyKey: 'whatsapp-accept-1',
    })).resolves.toEqual({ requestId: '40000000-0000-4000-8000-000000000001', state: 'accepted', version: 2 });
    expect(h.providerInbox).toHaveBeenCalledWith(expect.anything(), actor, '30000000-0000-4000-8000-000000000001');
    expect(h.providerDecision).toHaveBeenCalledWith(expect.anything(), actor, expect.objectContaining({
      requestId: '40000000-0000-4000-8000-000000000001', state: 'accepted', key: 'whatsapp-accept-1',
    }));
    expect(h.publishGate5ProviderDecisionToSeeker).toHaveBeenCalledWith(expect.anything(), {
      requestId: '40000000-0000-4000-8000-000000000001', state: 'accepted', version: 2,
    });
  });

  it('fails closed before the inbox/decision service for missing provider identity or disabled release controls', async () => {
    h.resolveProviderExperience.mockResolvedValueOnce({ providerId: null, providerType: 'PHARMACY' });
    await expect(service().viewRequests(actor)).rejects.toThrow(/provider identity/i);
    expect(h.providerInbox).not.toHaveBeenCalled();

    const disabled = new ProviderWhatsAppRequestOperations({} as never, {
      geography: 'IN-UTTARAKHAND', whatsappChannelAvailable: true,
      controls: [{ ...controls[0], transactionActionEnabled: false }],
    });
    await expect(disabled.decideRequest(actor, {
      requestId: '40000000-0000-4000-8000-000000000001', state: 'rejected', version: 1,
      evidence: 'SYNTHETIC unavailable', idempotencyKey: 'whatsapp-reject-1',
    })).rejects.toThrow(/transaction_action_disabled/);
    expect(h.providerDecision).not.toHaveBeenCalled();
  });

  it('propagates existing provider ownership or revoked-staff denial without accepting a caller-selected provider', async () => {
    h.providerDecision.mockRejectedValueOnce(Object.assign(new Error('Provider ownership required'), { code: '42501' }));
    await expect(service().decideRequest(actor, {
      requestId: '40000000-0000-4000-8000-000000000001', state: 'rejected', version: 1,
      evidence: 'SYNTHETIC unavailable', idempotencyKey: 'whatsapp-reject-2',
    })).rejects.toThrow(/ownership/i);
    h.resolveProviderExperience.mockRejectedValueOnce(Object.assign(new Error('Staff membership revoked'), { code: '42501' }));
    await expect(service().viewRequests(actor)).rejects.toThrow(/revoked/i);
  });
});
