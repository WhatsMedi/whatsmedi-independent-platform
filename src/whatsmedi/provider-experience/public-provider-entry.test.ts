import { describe, expect, it } from 'vitest';
import { PROVIDER_ONBOARDING_CATEGORIES, PROVIDER_TYPES } from './provider-type-registry';
import {
  publicProviderEntryFromValues,
  publicProviderLoginHref,
  publicProviderEntryNextPath,
  publicProviderRegistrationHref,
  publicCategoryOnboardingHref,
} from './public-provider-entry';

describe('public provider entry bridge', () => {
  it('exposes the frozen fourteen-category onboarding taxonomy without granting unsupported activation', () => {
    expect(PROVIDER_ONBOARDING_CATEGORIES).toHaveLength(14);
    expect(new Set(PROVIDER_ONBOARDING_CATEGORIES.map((item) => item.slug)).size).toBe(14);
    expect(PROVIDER_ONBOARDING_CATEGORIES.find((item) => item.slug === 'phlebotomists')?.providerType).toBeNull();
    expect(PROVIDER_ONBOARDING_CATEGORIES.find((item) => item.slug === 'doctors')?.providerType).toBe('DOCTOR');
  });

  it('accepts every registry provider type as a non-authoritative public hint', () => {
    for (const providerType of PROVIDER_TYPES) {
      expect(publicProviderEntryFromValues({ providerType, source: 'public' })).toEqual({ providerType, source: 'public' });
    }
  });

  it('rejects malformed, unsupported, and untrusted source values', () => {
    expect(publicProviderEntryFromValues({ providerType: 'UNKNOWN', source: 'public' })).toBeNull();
    expect(publicProviderEntryFromValues({ providerType: 'DOCTOR', source: 'whatsapp' })).toBeNull();
    expect(publicProviderEntryFromValues({ providerType: null, source: 'public' })).toBeNull();
  });

  it('builds a fixed signup destination without identity, credential, or authority data', () => {
    const url = new URL(publicProviderRegistrationHref('http://localhost:3111', 'PHARMACY'));
    expect(url.pathname).toBe('/signup');
    expect(Object.fromEntries(url.searchParams)).toEqual({ next: '/provider', providerType: 'PHARMACY', source: 'public' });
    expect(url.toString()).not.toMatch(/password|token|credential|licen[cs]e|document|email|phone/i);
  });

  it('preserves category context while keeping unsupported categories Early Access', () => {
    expect(publicCategoryOnboardingHref('', 'doctors')).toBe('/signup?role=provider&providerCategory=doctors&providerType=DOCTOR&source=public');
    expect(publicCategoryOnboardingHref('', 'phlebotomists')).toBe('/signup?role=provider&providerCategory=phlebotomists');
  });

  it('fails closed to the fixed provider destination', () => {
    expect(publicProviderEntryNextPath('/provider')).toBe('/provider');
    expect(publicProviderEntryNextPath('/dashboard')).toBe('/provider');
    expect(publicProviderEntryNextPath('https://example.test')).toBe('/provider');
  });

  it('continues only a validated public hint through ordinary sign-in', () => {
    const entry = publicProviderEntryFromValues({
      providerType: 'DIAGNOSTIC_LAB',
      source: 'public',
    });
    expect(publicProviderLoginHref(entry)).toBe('/login?next=%2Fprovider');
    expect(publicProviderLoginHref(null)).toBe('/login');
  });
});
