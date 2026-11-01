import { describe, expect, it } from 'vitest';
import {
  UNIVERSAL_PROVIDER_PROFILES,
  UNIVERSAL_PROVIDER_STACK,
  universalProviderProfile,
} from './universal-provider-platform';

const FROZEN_ORDER = [
  'hospitals', 'doctors', 'clinics', 'optical', 'dental', 'diagnostics',
  'phlebotomists', 'pharmacies', 'homecare', 'ambulance-services',
  'rehabilitation', 'wellness', 'allied-healthcare', 'specialty-care',
];

describe('universal provider technology contract', () => {
  it('covers the exact frozen fourteen-category order from one registry', () => {
    expect(UNIVERSAL_PROVIDER_PROFILES.map((profile) => profile.slug)).toEqual(FROZEN_ORDER);
    expect(new Set(UNIVERSAL_PROVIDER_PROFILES.map((profile) => profile.slug)).size).toBe(14);
  });

  it('gives every category the same governed platform structure', () => {
    expect(UNIVERSAL_PROVIDER_PROFILES.every((profile) =>
      UNIVERSAL_PROVIDER_STACK.every((layer) => profile.structure.includes(layer))
    )).toBe(true);
    expect(UNIVERSAL_PROVIDER_PROFILES.every((profile) =>
      profile.process.length > 0 && profile.outcomes.length > 0 && profile.evidence.length > 0 && profile.continuity.length > 0
    )).toBe(true);
  });

  it('keeps categories without an approved activation pack restricted', () => {
    expect(universalProviderProfile('optical')?.state).toBe('RESTRICTED_PREVIEW');
    expect(universalProviderProfile('phlebotomists')?.state).toBe('RESTRICTED_PREVIEW');
    expect(universalProviderProfile('optical')?.workflowIds).toEqual([]);
    expect(universalProviderProfile('phlebotomists')?.workflowIds).toEqual([]);
  });

  it('derives supported workflows and credential requirements from existing contracts', () => {
    const doctors = universalProviderProfile('doctors');
    expect(doctors?.state).toBe('AVAILABLE_IN_CONTRACT');
    expect(doctors?.workflowIds).toContain('consultation');
    expect(doctors?.requiredCredentials).toContain('professional_registration');
  });

  it('provides scope, roles, capability status, AI boundary and audit mapping for every category', () => {
    expect(UNIVERSAL_PROVIDER_PROFILES.every((profile) =>
      profile.regulatedScope && profile.approvedRoles.length > 0 && profile.availableCapabilities.length > 0 &&
      profile.plannedCapabilities.length > 0 && profile.aiPolicy && profile.trustBoundaries.length > 0 &&
      profile.auditEvents.length > 0 && profile.integrations.length > 0
    )).toBe(true);
  });
});
