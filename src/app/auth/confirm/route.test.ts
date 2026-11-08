import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const { auth } = vi.hoisted(() => ({ auth: {
  exchangeCodeForSession: vi.fn(), verifyOtp: vi.fn(), getUser: vi.fn(),
} }));
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(async () => ({ auth })) }));
import { GET } from './route';
import { signupConfirmationUrl } from '@/lib/auth/signup-confirmation';

describe('signup confirmation boundary', () => {
  afterEach(() => vi.unstubAllEnvs());
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'test');
    auth.exchangeCodeForSession.mockReset().mockResolvedValue({ error: null });
    auth.verifyOtp.mockReset().mockResolvedValue({ error: null });
    auth.getUser.mockReset().mockResolvedValue({ data: { user: { id: 'synthetic-user', email_confirmed_at: '2026-11-07T00:00:00Z' } }, error: null });
  });
  it.each(['/provider', '/whatsmedi-ai?view=Today'])('round-trips the signup destination: %s', async next => {
    const url = new URL(signupConfirmationUrl('https://preview.example', next, null));
    url.searchParams.set('code', 'fixture');
    const response = await GET(new Request(url));
    expect(response.headers.get('location')).toBe(new URL(next, url.origin).toString());
  });
  it('confirms provider signup without a recovery cookie or access grant', async () => {
    const response = await GET(new Request('https://preview.example/auth/confirm?code=fixture&next=/provider'));
    expect(response.headers.get('location')).toBe('https://preview.example/provider');
    expect(response.headers.get('set-cookie')).toBeNull();
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
  it('preserves a scoped invitation and encodes its path', async () => {
    const response = await GET(new Request('https://preview.example/auth/confirm?code=fixture&invite=a%2Fb'));
    expect(response.headers.get('location')).toBe('https://preview.example/join/a%2Fb');
  });
  it('rejects external destinations even after a valid exchange', async () => {
    const response = await GET(new Request('https://preview.example/auth/confirm?code=fixture&next=https://evil.example'));
    expect(response.headers.get('location')).toBe('https://preview.example/whatsmedi-ai?view=Today');
  });
  it('does not treat password recovery as signup confirmation', async () => {
    const response = await GET(new Request('https://preview.example/auth/confirm?token_hash=fixture&type=recovery'));
    expect(response.headers.get('location')).toContain('confirmation_invalid');
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });
  it('verifies a signup token and checks the resulting user', async () => {
    await GET(new Request('https://preview.example/auth/confirm?token_hash=fixture&type=signup&next=/seekers'));
    expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: 'fixture', type: 'signup' });
    expect(auth.getUser).toHaveBeenCalled();
  });
  it('fails closed for an unconfirmed user', async () => {
    auth.getUser.mockResolvedValueOnce({ data: { user: { email_confirmed_at: null } }, error: null });
    const response = await GET(new Request('https://preview.example/auth/confirm?code=fixture&next=/provider'));
    expect(response.headers.get('location')).toContain('/login?error=confirmation_invalid');
  });
  it('does not echo provider exceptions or tokens into redirects', async () => {
    auth.exchangeCodeForSession.mockRejectedValueOnce(new Error('private-provider-detail'));
    const response = await GET(new Request('https://preview.example/auth/confirm?code=private-token'));
    expect(response.headers.get('location')).not.toMatch(/private-token|private-provider-detail/);
  });
});
