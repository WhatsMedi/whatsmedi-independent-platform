import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WhatsMediCrmAppointmentAdapter } from './whatsmedi-crm-appointment-adapter';

const io = vi.hoisted(() => ({ mapping: vi.fn(), insert: vi.fn() }));
vi.mock('../identity/supabase-repository', () => ({
  createServiceRoleIdentityRepository: () => ({
    findMappingByPersonId: io.mapping,
  }),
}));
vi.mock('../crm/appointment-transaction', () => ({
  createAppointmentTransaction: io.insert,
}));

const request = {
  accountId: 'account-1',
  personId: 'person-1',
  providerId: 'provider-1',
  appointmentType: 'consultation',
  scheduledAt: '2026-09-27T10:00:00Z',
};
beforeEach(() => {
  io.mapping.mockResolvedValue({ wacrmContactId: 'contact-1' });
  io.insert.mockResolvedValue({ id: 'appointment-1', status: 'scheduled' });
});
describe('CRM appointment adapter: attribution and truthful outcome', () => {
  it('reports a local CRM request as pending provider confirmation', async () => {
    const result = await new WhatsMediCrmAppointmentAdapter().create(request);
    expect(result).toMatchObject({
      appointmentId: 'appointment-1',
      status: 'pending',
    });
    expect(io.mapping).toHaveBeenCalledWith('account-1', 'person-1');
    expect(io.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        accountId: 'account-1',
        personId: 'person-1',
        contactId: 'contact-1',
      })
    );
  });
  it('rejects an injected contact outside the person mapping before a write', async () => {
    await expect(
      new WhatsMediCrmAppointmentAdapter().create({
        ...request,
        contactId: 'other',
      })
    ).rejects.toThrow('does not match');
    expect(io.insert).not.toHaveBeenCalled();
  });
  it('requires a mapping even when the caller supplies a contact', async () => {
    io.mapping.mockResolvedValue(null);
    await expect(
      new WhatsMediCrmAppointmentAdapter().create({
        ...request,
        contactId: 'contact-1',
      })
    ).rejects.toThrow('No WhatsMedi');
    expect(io.insert).not.toHaveBeenCalled();
  });
  it('does not turn database failure into appointment success', async () => {
    io.insert.mockRejectedValue(new Error('database unavailable'));
    await expect(
      new WhatsMediCrmAppointmentAdapter().create(request)
    ).rejects.toThrow('database unavailable');
  });
});
