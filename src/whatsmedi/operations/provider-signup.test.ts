import { describe, expect, it } from 'vitest';
import {
  providerSignupCommand,
  PROVIDER_ENTRY_CHANNELS,
} from './provider-signup';

const input = {
  displayName: ' SYNTHETIC Provider ',
  organisationName: 'SYNTHETIC Organisation',
  clinicName: 'SYNTHETIC Clinic',
  providerType: 'DOCTOR',
  channel: 'web',
};

describe('provider signup command', () => {
  it('keeps channel as attribution and omits any caller account id', () => {
    expect(providerSignupCommand(input)).toEqual({
      displayName: 'SYNTHETIC Provider',
      organisationName: 'SYNTHETIC Organisation',
      clinicName: 'SYNTHETIC Clinic',
      providerType: 'DOCTOR',
      channel: 'web',
    });
    expect(providerSignupCommand(input)).not.toHaveProperty('accountId');
  });

  it('accepts each future entry channel without a separate identity', () => {
    for (const channel of PROVIDER_ENTRY_CHANNELS) {
      expect(providerSignupCommand({ ...input, channel }).channel).toBe(
        channel
      );
    }
  });

  it('stores an optional referral reference as context', () => {
    expect(
      providerSignupCommand({ ...input, referralReference: ' medimitra-1 ' })
        .referralReference
    ).toBe('medimitra-1');
  });

  it('rejects an unknown channel before any provisioning', () => {
    expect(() =>
      providerSignupCommand({ ...input, channel: 'sms' })
    ).toThrow(/Unknown provider entry channel/);
  });

  it('rejects a missing provider name', () => {
    expect(() =>
      providerSignupCommand({ ...input, displayName: ' ' })
    ).toThrow(/Provider name required/);
  });

  it('accepts independently configured doctor and laboratory types', () => {
    expect(providerSignupCommand(input).providerType).toBe('DOCTOR');
    expect(providerSignupCommand({ ...input, providerType: 'DIAGNOSTIC_LAB' }).providerType).toBe('DIAGNOSTIC_LAB');
  });

  it('uses the canonical pharmacy provisioning payload across entry channels', () => {
    for (const channel of PROVIDER_ENTRY_CHANNELS) {
      expect(providerSignupCommand({ ...input, providerType: 'PHARMACY', channel })).toEqual({
        displayName: 'SYNTHETIC Provider',
        organisationName: 'SYNTHETIC Organisation',
        clinicName: 'SYNTHETIC Clinic',
        providerType: 'PHARMACY',
        channel,
      });
    }
  });

  it('rejects inherited registry keys before any provisioning', () => {
    for (const providerType of ['constructor', '__proto__', 'toString', 'hasOwnProperty'])
      expect(() => providerSignupCommand({ ...input, providerType })).toThrow(/Unsupported provider type/);
  });

  it('rejects a provider type outside the shared registry', () => {
    expect(() => providerSignupCommand({ ...input, providerType: 'UNKNOWN' })).toThrow(/Unsupported provider type/);
  });
});
