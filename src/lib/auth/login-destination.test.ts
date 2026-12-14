import { describe, expect, it } from 'vitest';
import { PHARMACY_SETUP_PATH, pharmacySetupSignInHref, continuitySignInHref, loginDestination, signupDestination, isProviderLoginDestination } from './login-destination';

describe('login return journeys', () => {
  it.each(['My%20Health', 'My%20Care'])('returns to the requested personal records panel: %s', view => {
    const destination = `/whatsmedi-ai?view=${view}`;
    expect(loginDestination(destination, null)).toBe(destination);
    expect(signupDestination(destination, null)).toContain(encodeURIComponent(destination));
  });
  it.each([undefined, 'now', 'next'] as const)('resumes the requested continuity section: %s', filter => {
    const href = new URL(continuitySignInHref(filter), 'https://example.test');
    expect(loginDestination(href.searchParams.get('next'), null)).toBe(
      filter ? `/whatsmedi-ai?view=${filter === 'now' ? 'Today' : 'Next'}` : '/seekers',
    );
  });
  it.each(['https://evil.test', '//evil.test', '/\\evil.test', '/whatsmedi-ai?next=https://evil.test', '/provider/../admin', '/whatsmedi-ai%3Fview=Next'])('rejects unsafe or unsupported return paths: %s', next => {
    expect(loginDestination(next, null)).toBe('/whatsmedi-ai?view=Today');
  });
  it('preserves provider and invitation entry paths', () => {
    expect(loginDestination('/provider/patients', null)).toBe('/provider/patients');
    expect(loginDestination('/whatsmedi-ai', 'a/b?x=y')).toBe('/join/a%2Fb%3Fx%3Dy');
    expect(loginDestination(null, null)).toBe('/whatsmedi-ai?view=Today');
  });
  it('keeps provider registration intent without granting access', () => {
    expect(signupDestination('/provider', null)).toBe('/signup?role=provider&next=%2Fprovider');
    expect(signupDestination('/provider/appointments', null)).toContain('role=provider');
    expect(isProviderLoginDestination('/provider/../admin')).toBe(false);
    expect(signupDestination('//evil.test', null)).toBe('/signup');
  });
  it('preserves only the exact pharmacy setup hint through sign-in and signup', () => {
    const url = new URL(pharmacySetupSignInHref(), 'https://example.test');
    const target = url.searchParams.get('next');
    expect(target).toBe(PHARMACY_SETUP_PATH);
    expect(loginDestination(target, null)).toBe(PHARMACY_SETUP_PATH);
    expect(signupDestination(target, null)).toContain('role=provider');
    expect(signupDestination(target, null)).toContain(encodeURIComponent(PHARMACY_SETUP_PATH));
    expect(loginDestination(PHARMACY_SETUP_PATH + '&accountId=spoof', null)).toBe('/whatsmedi-ai?view=Today');
    expect(loginDestination(PHARMACY_SETUP_PATH, 'a/b')).toBe('/join/a%2Fb');
  });
  it('keeps seeker continuity and invitations during account creation', () => {
    expect(signupDestination('/whatsmedi-ai?view=Today', null)).toBe('/signup?role=seeker&next=%2Fwhatsmedi-ai%3Fview%3DToday');
    expect(signupDestination('/provider', 'a/b')).toBe('/signup?invite=a%2Fb');
  });
});
