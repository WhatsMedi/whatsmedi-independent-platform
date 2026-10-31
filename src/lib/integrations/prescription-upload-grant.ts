import { createHmac, timingSafeEqual } from 'node:crypto';

export type PrescriptionUploadGrant = {
  accountId: string;
  uploadSessionId: string;
  expiresAt: number;
  nonce: string;
};

/**
 * Short-lived server-issued grant for one account and upload session.
 * This proves the server issued a scoped token, NOT customer identity.
 * Bind the grant issuance to verified customer/session ownership separately.
 */
export function issuePrescriptionUploadGrant(
  grant: PrescriptionUploadGrant,
  secret: string,
): string {
  if (!secret || secret.length < 32) throw new Error('weak_upload_grant_secret');
  if (!grant.accountId || !grant.uploadSessionId || !grant.nonce ||
      !Number.isSafeInteger(grant.expiresAt)) throw new Error('invalid_upload_grant');
  const payload = Buffer.from(JSON.stringify(grant), 'utf8').toString('base64url');
  const mac = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${mac}`;
}

export function verifyPrescriptionUploadGrant(args: {
  token: string;
  secret: string;
  accountId: string;
  uploadSessionId: string;
  now?: number;
}): boolean {
  const { token, secret, accountId, uploadSessionId, now = Date.now() } = args;
  if (!secret || secret.length < 32 || !token || token.length > 2048) return false;
  const pieces = token.split('.');
  if (pieces.length !== 2) return false;
  const [payload, mac] = pieces;
  if (!/^[A-Za-z0-9_-]+$/.test(payload) || !/^[A-Za-z0-9_-]+$/.test(mac)) return false;
  const expected = createHmac('sha256', secret).update(payload).digest();
  const received = Buffer.from(mac, 'base64url');
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return false;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    const grant = parsed as Record<string, unknown>;
    return grant.accountId === accountId &&
      grant.uploadSessionId === uploadSessionId &&
      typeof grant.nonce === 'string' && grant.nonce.length >= 16 &&
      typeof grant.expiresAt === 'number' && Number.isSafeInteger(grant.expiresAt) &&
      grant.expiresAt > now && grant.expiresAt <= now + 15 * 60_000;
  } catch {
    return false;
  }
}
