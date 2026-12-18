import { describe, expect, it } from 'vitest';
import { digitalPresenceReadiness } from './digital-presence-readiness';

const verified = { provider_type: 'DOCTOR', lifecycle_state: 'pending_review', verification_status: 'verified', public_listing_enabled: false };
describe('digital presence publication boundaries', () => {
  it('requires independent publication approval after verification', () => {
    expect(digitalPresenceReadiness(verified)).toBe('publication_required');
  });
  it('never interprets listing permission as a validated public destination', () => {
    expect(digitalPresenceReadiness({ ...verified, public_listing_enabled: true })).toBe('destination_required');
  });
  it('fails closed for pending or missing verification and unknown lifecycle', () => {
    expect(digitalPresenceReadiness({ ...verified, verification_status: 'pending_review' })).toBe('verification_required');
    expect(digitalPresenceReadiness({ ...verified, verification_status: undefined })).toBe('verification_required');
    expect(digitalPresenceReadiness({ ...verified, lifecycle_state: 'unknown' })).toBe('verification_required');
  });
  it('prioritises restrictions over verification and publication flags', () => {
    expect(digitalPresenceReadiness({ ...verified, lifecycle_state: 'paused', public_listing_enabled: true })).toBe('restricted');
    expect(digitalPresenceReadiness({ ...verified, verification_status: 'suspended', public_listing_enabled: true })).toBe('restricted');
  });
  it('supports clinic and hospital configurations without changing unrelated categories', () => {
    expect(digitalPresenceReadiness({ ...verified, provider_type: 'CLINIC' })).toBe('publication_required');
    expect(digitalPresenceReadiness({ ...verified, provider_type: 'HOSPITAL' })).toBe('publication_required');
    expect(digitalPresenceReadiness({ ...verified, provider_type: 'PHARMACY' })).toBeNull();
    expect(digitalPresenceReadiness(null)).toBeNull();
  });
});
