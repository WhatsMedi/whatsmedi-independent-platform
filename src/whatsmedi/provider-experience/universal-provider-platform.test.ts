import { describe, expect, it } from 'vitest';
import {
  authorizeProviderCategory,
  UNIVERSAL_PROVIDER_LIFECYCLE,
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

  it('preserves the recovered eleven-stage lifecycle without turning it into entitlement', () => {
    expect(UNIVERSAL_PROVIDER_LIFECYCLE.map((stage) => stage.stage)).toEqual([
      'Discover', 'Register', 'Verify', 'Set up', 'Activate', 'Receive requests',
      'Review and confirm', 'Assign and deliver', 'Close and reconcile', 'Follow up', 'Grow',
    ]);
    expect(UNIVERSAL_PROVIDER_PROFILES.every((profile) => profile.lifecycle === UNIVERSAL_PROVIDER_LIFECYCLE)).toBe(true);
    expect(UNIVERSAL_PROVIDER_LIFECYCLE.map((stage) => stage.action).join(' ')).toContain('server-authorized readiness checks');
    expect(UNIVERSAL_PROVIDER_LIFECYCLE.map((stage) => stage.action).join(' ')).toContain('consent-scoped');
  });

  it('keeps only categories without an approved activation pack restricted', () => {
    expect(universalProviderProfile('optical')?.state).toBe('AVAILABLE_IN_CONTRACT');
    expect(universalProviderProfile('specialty-care')?.state).toBe('AVAILABLE_IN_CONTRACT');
    expect(universalProviderProfile('phlebotomists')?.state).toBe('RESTRICTED_PREVIEW');
    expect(universalProviderProfile('optical')?.workflowIds).toContain('optical_exam_coordination');
    expect(universalProviderProfile('phlebotomists')?.workflowIds).toEqual([]);
  });

  it('derives supported workflows and credential requirements from existing contracts', () => {
    const doctors = universalProviderProfile('doctors');
    expect(doctors?.state).toBe('AVAILABLE_IN_CONTRACT');
    expect(doctors?.workflowIds).toContain('consultation');
    expect(doctors?.requiredCredentials).toContain('professional_registration');
  });

  it('requires server-bound account, category and verification before provider access', () => {
    const base = {
      authenticated: true,
      actorAccountId: 'account-a',
      requestedAccountId: 'account-a',
      providerType: 'DOCTOR' as const,
      verificationStatus: 'verified' as const,
      credentialsComplete: true,
      organisationVerified: true,
      paused: false,
    };
    expect(authorizeProviderCategory('doctors', base).permitted).toBe(true);
    expect(authorizeProviderCategory('doctors', { ...base, requestedAccountId: 'account-b' })).toMatchObject({
      permitted: false,
      reason: 'cross_account',
    });
    expect(authorizeProviderCategory('hospitals', base)).toMatchObject({
      permitted: false,
      reason: 'category_mismatch',
    });
    expect(authorizeProviderCategory('optical', { ...base, providerType: null })).toMatchObject({
      permitted: false,
      reason: 'category_mismatch',
    });
    expect(authorizeProviderCategory('optical', { ...base, providerType: 'OPTICAL_PRACTICE' })).toMatchObject({
      permitted: true,
    });
    expect(authorizeProviderCategory('phlebotomists', { ...base, providerType: null })).toMatchObject({
      permitted: false,
      reason: 'restricted_preview',
    });
    expect(authorizeProviderCategory('doctors', { ...base, verificationStatus: 'pending' })).toMatchObject({
      permitted: false,
      reason: 'provider_ineligible',
    });
  });

  it('provides scope, roles, capability status, AI boundary and audit mapping for every category', () => {
    expect(UNIVERSAL_PROVIDER_PROFILES.every((profile) =>
      profile.regulatedScope && profile.approvedRoles.length > 0 && profile.availableCapabilities.length > 0 &&
      profile.plannedCapabilities.length > 0 && profile.aiPolicy && profile.trustBoundaries.length > 0 &&
      profile.auditEvents.length > 0 && profile.integrations.length > 0
    )).toBe(true);
  });
});
