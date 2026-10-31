import { describe, expect, it } from 'vitest';

import {
  issuePrescriptionUploadGrant,
  verifyPrescriptionUploadGrant,
} from '@/lib/integrations/prescription-upload-grant';

const secret = 'a-very-long-development-test-secret-1234567890';
const now = 1_800_000_000_000;
const grant = {
  accountId: 'account-A',
  uploadSessionId: 'session-A',
  expiresAt: now + 5 * 60_000,
  nonce: 'unique-unguessable-nonce-123',
};

describe('prescription upload grant verification', () => {
  it('accepts a correctly signed, scoped and unexpired grant', () => {
    const token = issuePrescriptionUploadGrant(grant, secret);
    expect(verifyPrescriptionUploadGrant({
      token, secret, accountId: 'account-A', uploadSessionId: 'session-A', now,
    })).toBe(true);
  });

  it('rejects cross-account and cross-session reuse', () => {
    const token = issuePrescriptionUploadGrant(grant, secret);
    expect(verifyPrescriptionUploadGrant({
      token, secret, accountId: 'account-B', uploadSessionId: 'session-A', now,
    })).toBe(false);
    expect(verifyPrescriptionUploadGrant({
      token, secret, accountId: 'account-A', uploadSessionId: 'session-B', now,
    })).toBe(false);
  });

  it('rejects expired, altered and far-future grants', () => {
    const token = issuePrescriptionUploadGrant(grant, secret);
    expect(verifyPrescriptionUploadGrant({
      token, secret, accountId: 'account-A', uploadSessionId: 'session-A',
      now: now + 6 * 60_000,
    })).toBe(false);
    expect(verifyPrescriptionUploadGrant({
      token: token + 'x', secret, accountId: 'account-A', uploadSessionId: 'session-A', now,
    })).toBe(false);
    const longToken = issuePrescriptionUploadGrant({ ...grant, expiresAt: now + 60 * 60_000 }, secret);
    expect(verifyPrescriptionUploadGrant({
      token: longToken, secret, accountId: 'account-A', uploadSessionId: 'session-A', now,
    })).toBe(false);
  });
});
