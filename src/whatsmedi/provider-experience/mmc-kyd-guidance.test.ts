import { describe, expect, it } from 'vitest';
import { getMmcKydGuidance, MMC_KYD_GUIDANCE } from './mmc-kyd-guidance';
import { PROVIDER_TYPES } from './provider-type-registry';

describe('MMC KYD informational guidance', () => {
  it('distinguishes practitioners from facilities', () => {
    expect(getMmcKydGuidance('DOCTOR')?.audience).toBe('practitioner');
    expect(getMmcKydGuidance('CLINIC')?.audience).toBe('facility');
    expect(getMmcKydGuidance('HOSPITAL')?.audience).toBe('facility');
  });
  it('does not assess or imply regulatory compliance', () => {
    for (const type of ['DOCTOR', 'CLINIC', 'HOSPITAL'] as const) {
      expect(getMmcKydGuidance(type)?.regulatoryStatus).toBe('not_assessed');
    }
  });
  it('does not offer MMC-specific guidance to unrelated categories', () => {
    for (const type of PROVIDER_TYPES.filter((t) => !['DOCTOR', 'CLINIC', 'HOSPITAL'].includes(t))) {
      expect(getMmcKydGuidance(type)).toBeNull();
    }
    expect(getMmcKydGuidance(null)).toBeNull();
    expect(getMmcKydGuidance(undefined)).toBeNull();
    expect(getMmcKydGuidance('UNKNOWN')).toBeNull();
    expect(getMmcKydGuidance({ providerType: 'DOCTOR' })).toBeNull();
  });
  it('uses fixed HTTPS official service destinations', () => {
    for (const url of [MMC_KYD_GUIDANCE.councilSearch, MMC_KYD_GUIDANCE.identityServices, MMC_KYD_GUIDANCE.notices, MMC_KYD_GUIDANCE.kydPortal]) {
      const parsed = new URL(url);
      expect(parsed.protocol).toBe('https:');
      expect(['www.maharashtramedicalcouncil.org.in', 'kyd.co.in']).toContain(parsed.hostname);
    }
  });
});
