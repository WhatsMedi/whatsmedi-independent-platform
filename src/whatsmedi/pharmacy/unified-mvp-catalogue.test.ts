import { describe, expect, it } from 'vitest';
import { PHARMACY_MVP_ROLES, PHARMACY_MVP_CAPABILITIES, pharmacyMvpCapability } from './unified-mvp-catalogue';

describe('unified pharmacy MVP catalogue (not authorization)', () => {
  it('declares unique role categories and known role references', () => {
    expect(new Set(PHARMACY_MVP_ROLES).size).toBe(13);
    for (const capability of Object.values(PHARMACY_MVP_CAPABILITIES)) {
      expect(capability.roles.length).toBeGreaterThan(0);
      expect(new Set(capability.roles).size).toBe(capability.roles.length);
      for (const role of capability.roles) expect(PHARMACY_MVP_ROLES).toContain(role);
    }
  });
  it('rejects unknown and inherited catalogue keys', () => {
    for (const key of ['unknown', '__proto__', 'constructor', 'toString', '']) {
      expect(pharmacyMvpCapability(key)).toBeNull();
    }
  });
  it('keeps regulated commerce deferred and blocked on WhatsApp', () => {
    for (const key of ['medicine.order', 'medicine.payment', 'medicine.delivery']) {
      expect(pharmacyMvpCapability(key)).toMatchObject({ phase: 'DEFERRED', whatsapp: 'blocked' });
    }
  });
  it('keeps credential approvals and professional review behind secure handoffs', () => {
    expect(pharmacyMvpCapability('licence.verify')).toMatchObject({ roles: ['compliance'], whatsapp: 'secure_handoff_candidate' });
    expect(pharmacyMvpCapability('pharmacist.verify')).toMatchObject({ roles: ['compliance'], whatsapp: 'secure_handoff_candidate' });
    expect(pharmacyMvpCapability('prescription.review')).toMatchObject({ roles: ['pharmacist'], whatsapp: 'secure_handoff_candidate' });
  });
  it('does not expose sensitive operations through ordinary conversation, except workspace selection which still requires separate authentication', () => {
    for (const [id, capability] of Object.entries(PHARMACY_MVP_CAPABILITIES)) {
      if (capability.sensitive && id !== 'workspace.select') {
        expect(capability.whatsapp).not.toBe('conversation_candidate');
        expect(capability.whatsapp).not.toBe('flow_candidate');
      }
    }
  });
});
