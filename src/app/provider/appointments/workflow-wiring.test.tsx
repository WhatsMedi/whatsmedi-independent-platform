import { beforeEach, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ProviderInboxSummary } from './provider-inbox-summary';

const mocks = vi.hoisted(() => ({ authorize: vi.fn(), context: vi.fn(), inbox: vi.fn(), unified: vi.fn() }));
vi.mock('@/whatsmedi/provider-experience/page-auth', () => ({ requireAuthorizedProvider: mocks.authorize }));
vi.mock('@/whatsmedi/provider-experience/service', () => ({ resolveProviderExperience: mocks.context }));
vi.mock('@/whatsmedi/carenetwork/service', () => ({ providerInbox: mocks.inbox }));
vi.mock('@/whatsmedi/provider-experience/provider-inbox', () => ({
  readProviderInbox: mocks.unified,
  countProviderInbox: () => ({ totalActionable: 1, followUpDue: 0 }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
import Page from './page';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.authorize.mockResolvedValue({ db: {}, authorization: { accountId: 'owned' } });
  mocks.context.mockResolvedValue({ providerId: 'server-provider' });
  mocks.inbox.mockResolvedValue([{ requestId: 'owned-request', version: 1, state: 'reserved', reservationExpired: false, startsAt: '2026-11-08T10:00:00Z', timezone: 'Asia/Kolkata' }]);
  mocks.unified.mockResolvedValue({ items: [], partial: true });
});

it('renders actionable assigned requests even when another inbox source is unavailable', async () => {
  const html = renderToStaticMarkup(await Page());
  expect(html).toContain('Accept');
  expect(html).toContain('Reject');
  expect(html).toContain('owned-request');
  expect(mocks.inbox).toHaveBeenCalledWith({}, { accountId: 'owned' }, 'server-provider');
});

it('does not fetch assigned requests without a server-resolved provider identity', async () => {
  mocks.context.mockResolvedValue({ providerId: null });
  const html = renderToStaticMarkup(await Page());
  expect(mocks.inbox).not.toHaveBeenCalled();
  expect(html).not.toContain('>Accept</button>');
});

it('propagates request read failure instead of displaying a misleading empty queue', async () => {
  mocks.inbox.mockRejectedValue(new Error('source unavailable'));
  await expect(Page()).rejects.toThrow('source unavailable');
});

it('keeps available source items visible alongside the partial-workload warning', () => {
  const html = renderToStaticMarkup(<ProviderInboxSummary partial items={[{ itemId: 'one', sourceId: 'request-one', sourceType: 'APPOINTMENT', providerId: 'p', state: 'WAITING_FOR_PROVIDER', sourceState: 'reserved', priority: 50, actionRequiredBy: 'PROVIDER', createdAt: '', updatedAt: '', provenance: 'canonical' }]} />);
  expect(html).toContain('request-one');
  expect(html).toContain('not a complete workload');
});
