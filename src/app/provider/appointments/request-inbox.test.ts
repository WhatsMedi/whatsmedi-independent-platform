import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

import { providerInboxActions } from './request-inbox';

describe('provider request inbox decisions', () => {
  it('exposes only Accept and Reject for an active reservation', () => {
    expect(
      providerInboxActions({ state: 'reserved', reservationExpired: false })
    ).toEqual(['accepted', 'rejected']);
  });

  it('does not expose decisions for expired or already-decided requests', () => {
    expect(
      providerInboxActions({ state: 'reserved', reservationExpired: true })
    ).toEqual([]);
    expect(
      providerInboxActions({ state: 'accepted', reservationExpired: false })
    ).toEqual([]);
    expect(
      providerInboxActions({ state: 'rejected', reservationExpired: false })
    ).toEqual([]);
  });
});
