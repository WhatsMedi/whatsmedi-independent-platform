import { describe, expect, it } from 'vitest';
import { parseEarlyAccessInput } from './contract';
import { EarlyAccessConflictError, MemoryEarlyAccessStore, registerEarlyAccess } from './service';
const tenant = '00000000-0000-4000-8000-000000000001';
const key = 'synthetic-idempotency-key-0001';
const base = { audience: 'seeker', fullName: 'Synthetic Seeker', email: 'SEEKER@example.invalid', privacyNoticeAcknowledged: true, marketingOptIn: false };
describe('Early Access contract', () => {
  it('validates all four audience shapes without health data', () => {
    expect(parseEarlyAccessInput(base).email).toBe('seeker@example.invalid');
    expect(parseEarlyAccessInput({ ...base, audience: 'clinician', professionalRole: 'Doctor', organizationName: 'Synthetic Clinic' }).audience).toBe('clinician');
    expect(parseEarlyAccessInput({ ...base, audience: 'provider_organization', organizationName: 'Synthetic Clinic', organizationType: 'clinic', contactRole: 'owner' }).audience).toBe('provider_organization');
    expect(parseEarlyAccessInput({ ...base, audience: 'developer_partner', organizationName: 'Synthetic Partner', partnerType: 'developer' }).audience).toBe('developer_partner');
  });
  it('requires acknowledgement and conditional fields', () => {
    expect(() => parseEarlyAccessInput({ ...base, privacyNoticeAcknowledged: false })).toThrow('Privacy notice');
    expect(() => parseEarlyAccessInput({ ...base, audience: 'clinician' })).toThrow('Profession');
  });
  it('is tenant-scoped and idempotent', async () => {
    const store = new MemoryEarlyAccessStore(); const input = parseEarlyAccessInput(base);
    const first = await registerEarlyAccess(store, { tenantId: tenant, input, idempotencyKey: key, privacyNoticeVersion: 'synthetic-v1' });
    const second = await registerEarlyAccess(store, { tenantId: tenant, input, idempotencyKey: key, privacyNoticeVersion: 'synthetic-v1' });
    expect(first.kind).toBe('created'); expect(second.kind).toBe('duplicate'); expect(store.snapshot()).toHaveLength(1);
    await expect(registerEarlyAccess(store, { tenantId: tenant, input: { ...input, fullName: 'Changed' }, idempotencyKey: key, privacyNoticeVersion: 'synthetic-v1' })).rejects.toBeInstanceOf(EarlyAccessConflictError);
  });
  it('returns the same durable receipt for two simultaneous pharmacy interest submissions', async () => {
    const store = new MemoryEarlyAccessStore();
    const input = parseEarlyAccessInput({ ...base, audience:'provider_organization', organizationName:'Fictional pharmacy', organizationType:'PHARMACY', contactRole:'owner' });
    const command = { tenantId:tenant, input, idempotencyKey:key, privacyNoticeVersion:'synthetic-v1' };
    const results = await Promise.all([registerEarlyAccess(store,command),registerEarlyAccess(store,command)]);
    expect(results.map(r=>r.kind).sort()).toEqual(['created','duplicate']);
    expect(results[0].correlationId).toBe(results[1].correlationId);
    expect(store.snapshot()).toHaveLength(1);
  });
  it('rejects competing pharmacy submissions with different premises rather than acknowledging the wrong record', async () => {
    const store = new MemoryEarlyAccessStore();
    const input = parseEarlyAccessInput({ ...base, audience:'provider_organization', organizationName:'Fictional pharmacy A', organizationType:'PHARMACY', contactRole:'owner' });
    const command = { tenantId:tenant, input, idempotencyKey:key, privacyNoticeVersion:'synthetic-v1' };
    const results = await Promise.allSettled([registerEarlyAccess(store,command),registerEarlyAccess(store,{...command,idempotencyKey:'synthetic-idempotency-key-0002',input:{...input,organizationName:'Fictional pharmacy B'}})]);
    expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
    expect(results.filter(r=>r.status==='rejected')).toHaveLength(1);
    expect(store.snapshot()).toHaveLength(1);
  });
  it('does not merge the same email across tenant or audience', async () => {
    const store = new MemoryEarlyAccessStore(); const seeker = parseEarlyAccessInput(base);
    await registerEarlyAccess(store, { tenantId: tenant, input: seeker, idempotencyKey: key, privacyNoticeVersion: 'synthetic-v1' });
    await registerEarlyAccess(store, { tenantId: '00000000-0000-4000-8000-000000000002', input: seeker, idempotencyKey: 'synthetic-idempotency-key-0002', privacyNoticeVersion: 'synthetic-v1' });
    await registerEarlyAccess(store, { tenantId: tenant, input: parseEarlyAccessInput({ ...base, audience: 'developer_partner', organizationName: 'Synthetic', partnerType: 'developer' }), idempotencyKey: 'synthetic-idempotency-key-0003', privacyNoticeVersion: 'synthetic-v1' });
    expect(store.snapshot()).toHaveLength(3);
  });
});
