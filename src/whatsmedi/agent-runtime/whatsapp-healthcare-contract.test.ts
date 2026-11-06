import { describe, expect, it } from 'vitest';
import {
  classifyWhatsAppHealthcareIntent,
  resolveWhatsAppHealthcareInteraction,
} from './whatsapp-healthcare-contract';
import type { ProviderWhatsAppReleaseControl } from '../provider-experience/whatsapp-release-controls';

const channel = { verified: true, flowAvailable: true, paymentAvailable: false };
const enabledPharmacy: ProviderWhatsAppReleaseControl = {
  providerType: 'PHARMACY', geography: 'IN-UTTARAKHAND', prepared: true,
  categoryEnabled: true, onboardingEnabled: true, requestMatchingEnabled: true,
  transactionActionEnabled: true, whatsappWorkflowEnabled: true,
};

describe('WhatsApp healthcare interaction contract', () => {
  it('resolves English, Hindi, and Hinglish seeker messages into a closed safe intent vocabulary', () => {
    expect(classifyWhatsAppHealthcareIntent('SEEKER', 'Mujhe doctor chahiye')).toBe('FIND_DOCTOR');
    expect(classifyWhatsAppHealthcareIntent('SEEKER', 'मुझे लैब रिपोर्ट समझनी है')).toBe('UNDERSTAND_REPORT');
    expect(classifyWhatsAppHealthcareIntent('SEEKER', 'Please book an appointment')).toBe('BOOK_OR_REQUEST');
  });

  it('requires server-resolved identity and consent before emitting a governed seeker action', () => {
    const denied = resolveWhatsAppHealthcareInteraction({
      participant: { role: 'SEEKER', identityVerified: true, revoked: false, consentActive: false },
      message: 'Book an appointment', channel,
    });
    expect(denied).toMatchObject({ intent: 'BOOK_OR_REQUEST', surface: 'NOT_ALLOWED', execution: 'NO_ACTION', reason: 'purpose_specific_consent_required' });
    const allowed = resolveWhatsAppHealthcareInteraction({
      participant: { role: 'SEEKER', identityVerified: true, revoked: false, consentActive: true },
      message: 'Book an appointment', channel,
    });
    expect(allowed).toMatchObject({ capability: 'SEEKER_REQUEST_SERVICE', execution: 'GOVERNED_ACTION_REQUIRED', delivery: 'NO_SEND' });
    expect(JSON.stringify(allowed)).not.toContain('accountId');
    expect(JSON.stringify(allowed)).not.toContain('providerId');
  });

  it('keeps clinical/emergency prompts and an unavailable channel fail-closed', () => {
    expect(resolveWhatsAppHealthcareInteraction({
      participant: { role: 'SEEKER', identityVerified: true, revoked: false, consentActive: true },
      message: 'This is an emergency and I need an ambulance', channel,
    })).toMatchObject({ surface: 'HUMAN_REVIEW_REQUIRED', execution: 'NO_ACTION', delivery: 'NO_SEND' });
    expect(resolveWhatsAppHealthcareInteraction({
      participant: { role: 'SEEKER', identityVerified: true, revoked: false, consentActive: true },
      message: 'What is healthy sleep?', channel: { ...channel, verified: false },
    })).toMatchObject({ surface: 'SECURE_WEB_REQUIRED', execution: 'NO_ACTION', reason: 'whatsapp_channel_unavailable' });
  });

  it('requires a server-derived provider release context before request actions become eligible for the governed bridge', () => {
    const base = {
      participant: { role: 'PROVIDER' as const, identityVerified: true, revoked: false, consentActive: true, providerType: 'PHARMACY' as const, geography: 'IN-UTTARAKHAND' },
      message: 'Please accept this request', channel,
    };
    expect(resolveWhatsAppHealthcareInteraction({ ...base, releaseControls: [{ ...enabledPharmacy, transactionActionEnabled: false }] }))
      .toMatchObject({ intent: 'ACCEPT_REQUEST', surface: 'NOT_ALLOWED', reason: 'transaction_action_disabled' });
    expect(resolveWhatsAppHealthcareInteraction({ ...base, releaseControls: [enabledPharmacy] }))
      .toMatchObject({ intent: 'ACCEPT_REQUEST', capability: 'PROVIDER_ACCEPT_REQUEST', surface: 'WHATSAPP_NATIVE', execution: 'GOVERNED_ACTION_REQUIRED', delivery: 'NO_SEND' });
    expect(resolveWhatsAppHealthcareInteraction({ ...base, participant: { ...base.participant, revoked: true }, releaseControls: [enabledPharmacy] }))
      .toMatchObject({ surface: 'NOT_ALLOWED', reason: 'server_resolved_identity_required' });
  });
});
