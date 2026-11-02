import { describe, expect, it } from 'vitest';
import {
  containsForbiddenIntegrationKey,
  JOINT_LAUNCH_CONTRACT_VERSION,
  WHATSMEDI_INTEGRATION_PATHS,
} from './joint-launch-contract';

describe('joint launch integration contract', () => {
  it('pins the version and canonical WhatsMedi-owned paths', () => {
    expect(JOINT_LAUNCH_CONTRACT_VERSION).toBe('v1');
    expect(WHATSMEDI_INTEGRATION_PATHS.privateWorkspace).toBe('/api/private-workspace');
    expect(WHATSMEDI_INTEGRATION_PATHS.earlyAccess).toBe('/api/v1/early-access/registrations');
  });

  it('rejects credentials and bearer material in integration payloads', () => {
    expect(containsForbiddenIntegrationKey({ subject: 'opaque', consent: { purpose: 'care' } })).toBe(false);
    expect(containsForbiddenIntegrationKey({ access_token: 'secret' })).toBe(true);
    expect(containsForbiddenIntegrationKey({ nested: { service_role_key: 'secret' } })).toBe(true);
  });
});
