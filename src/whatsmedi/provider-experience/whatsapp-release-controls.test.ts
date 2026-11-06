import { describe, expect, it } from 'vitest';
import {
  authorizeProviderWhatsAppRelease,
  type ProviderWhatsAppReleaseControl,
} from './whatsapp-release-controls';

const pharmacy: ProviderWhatsAppReleaseControl = {
  providerType: 'PHARMACY',
  geography: 'IN-UTTARAKHAND',
  prepared: true,
  categoryEnabled: false,
  onboardingEnabled: false,
  requestMatchingEnabled: false,
  transactionActionEnabled: false,
  whatsappWorkflowEnabled: false,
};

describe('provider WhatsApp release controls', () => {
  it('keeps a prepared category inaccessible until every required activation gate is enabled', () => {
    expect(
      authorizeProviderWhatsAppRelease({
        providerType: 'PHARMACY',
        geography: pharmacy.geography,
        operation: 'ONBOARD',
        whatsappChannelAvailable: true,
        controls: [pharmacy],
      }),
    ).toEqual({ permitted: false, reason: 'category_disabled' });

    expect(
      authorizeProviderWhatsAppRelease({
        providerType: 'PHARMACY',
        geography: pharmacy.geography,
        operation: 'ONBOARD',
        whatsappChannelAvailable: true,
        controls: [{ ...pharmacy, categoryEnabled: true }],
      }),
    ).toEqual({ permitted: false, reason: 'whatsapp_workflow_disabled' });
  });

  it('keeps category, geography, and WhatsApp channel activation independently scoped', () => {
    const enabled = {
      ...pharmacy,
      categoryEnabled: true,
      onboardingEnabled: true,
      requestMatchingEnabled: true,
      transactionActionEnabled: true,
      whatsappWorkflowEnabled: true,
    };
    expect(
      authorizeProviderWhatsAppRelease({
        providerType: 'PHARMACY',
        geography: enabled.geography,
        operation: 'ACCEPT_REQUEST',
        whatsappChannelAvailable: true,
        controls: [enabled],
      }),
    ).toMatchObject({ permitted: true });
    expect(
      authorizeProviderWhatsAppRelease({
        providerType: 'DOCTOR',
        geography: enabled.geography,
        operation: 'ACCEPT_REQUEST',
        whatsappChannelAvailable: true,
        controls: [enabled],
      }),
    ).toEqual({ permitted: false, reason: 'release_not_configured' });
    expect(
      authorizeProviderWhatsAppRelease({
        providerType: 'PHARMACY',
        geography: 'IN-DELHI',
        operation: 'ACCEPT_REQUEST',
        whatsappChannelAvailable: true,
        controls: [enabled],
      }),
    ).toEqual({ permitted: false, reason: 'release_not_configured' });
    expect(
      authorizeProviderWhatsAppRelease({
        providerType: 'PHARMACY',
        geography: enabled.geography,
        operation: 'ACCEPT_REQUEST',
        whatsappChannelAvailable: false,
        controls: [enabled],
      }),
    ).toEqual({ permitted: false, reason: 'whatsapp_channel_unavailable' });
  });
});
