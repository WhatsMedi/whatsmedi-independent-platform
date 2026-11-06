import { describe, expect, it, vi } from 'vitest';

const resolveWhatsMediContact = vi.fn();
const runWhatsMediHealthInformation = vi.fn();

vi.mock('../identity/service', () => ({
  IdentityService: class {},
}));

vi.mock('./whatsapp-health-information', () => ({
  runWhatsMediHealthInformation,
}));

describe('handleWhatsAppHealthRequest', () => {
  it('resolves the external WhatsApp contact to a WhatsMedi person before execution', async () => {
    resolveWhatsMediContact.mockResolvedValue({
      person: {
        id: 'person-456',
      },
      whatsappIdentity: {
        id: 'identity-1',
        status: 'active',
        accountId: 'account-123',
        personId: 'person-456',
      },
      mapping: {
        accountId: 'account-123',
        externalContactId: 'contact-789',
        personId: 'person-456',
        whatsappIdentityId: 'identity-1',
      },
    });

    runWhatsMediHealthInformation.mockResolvedValue({
      status: 'completed',
      message: 'ok',
    });

    const { handleWhatsAppHealthRequest } =
      await import('./whatsapp-health-adapter');

    const identityService = {
      resolveWhatsMediContact,
    } as never;

    const db = {} as never;

    const result = await handleWhatsAppHealthRequest(
      db,
      identityService,
      {
        accountId: 'account-123',
        externalContactId: 'contact-789',
        phone: '+919999999999',
        phoneNormalized: '+919999999999',
        waUserId: 'wa-user-789',
        name: 'Test User',
        source: 'whatsapp',
      },
      {
        accountId: 'account-123',
        actorType: 'patient',
        actorId: 'contact-789',
        message: 'Explain my report',
        correlationId: 'wa-msg-001',
      }
    );

    expect(resolveWhatsMediContact).toHaveBeenCalledWith({
      accountId: 'account-123',
      externalContactId: 'contact-789',
      phone: '+919999999999',
      phoneNormalized: '+919999999999',
      waUserId: 'wa-user-789',
      name: 'Test User',
      source: 'whatsapp',
    });

    expect(runWhatsMediHealthInformation).toHaveBeenCalledWith({
      db,
      accountId: 'account-123',
      personId: 'person-456',
      actorType: 'patient',
      actorId: 'person-456',
      message: 'Explain my report',
      correlationId: 'wa-msg-001',
    });

    expect(result.status).toBe('completed');
  });
});
