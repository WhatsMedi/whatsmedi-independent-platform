import { beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetRateLimitForTests } from '@/lib/rate-limit';
import { __resetEarlyAccessForTests, createEarlyAccessPost, runtimeConfig, type EarlyAccessRuntimeConfig } from './handler';
import { MemoryEarlyAccessStore } from '@/whatsmedi/early-access/service';

const origin = 'http://localhost:3120';
const tenant = '11111111-1111-4111-8111-111111111111';
const runtime: EarlyAccessRuntimeConfig = { enabled: true, tenantId: tenant, noticeVersion: 'synthetic-v1', expectedOrigin: origin, production: false };
const testStore = new MemoryEarlyAccessStore();
const post = createEarlyAccessPost(() => runtime, testStore);
let counter = 0;
function request(body: object, key?: string, requestOrigin = origin) {
  counter += 1;
  return new Request(`${origin}/api/v1/early-access/registrations`, { method: 'POST', headers: { origin: requestOrigin, 'content-type': 'application/json', 'idempotency-key': key ?? `synthetic-route-key-${String(counter).padStart(4,'0')}` }, body: JSON.stringify(body) });
}
function body(audience: string, suffix: string) {
  const common = { audience, fullName: `Synthetic ${suffix}`, email: `${suffix}@example.invalid`, privacyNoticeAcknowledged: true, marketingOptIn: false };
  if (audience === 'clinician') return { ...common, organizationName: 'Synthetic Clinic', professionalRole: 'Doctor' };
  if (audience === 'provider_organization') return { ...common, organizationName: 'Synthetic Clinic', organizationType: 'clinic', contactRole: 'owner' };
  if (audience === 'developer_partner') return { ...common, organizationName: 'Synthetic Partner', partnerType: 'developer' };
  return common;
}
beforeEach(() => { counter = 0; __resetRateLimitForTests(); __resetEarlyAccessForTests(); testStore.clear(); });
describe('POST /api/v1/early-access/registrations', () => {
  it('fails closed when disabled', async () => { const disabled = createEarlyAccessPost(() => ({ ...runtime, enabled: false })); expect((await disabled(request(body('seeker','disabled')))).status).toBe(503); });
  it.each(['seeker','clinician','provider_organization','developer_partner'])('persists a synthetic %s request only after validated input', async audience => { const response = await post(request(body(audience, audience))); const payload = await response.json(); expect(response.status, JSON.stringify(payload)).toBe(201); expect(payload.status).toBe('received'); });
  it('denies cross-origin, missing consent and invalid audience', async () => { expect((await post(request(body('seeker','origin'), undefined, 'https://attacker.invalid'))).status).toBe(403); expect((await post(request({ ...body('seeker','consent'), privacyNoticeAcknowledged: false }))).status).toBe(422); expect((await post(request(body('unsupported','audience')))).status).toBe(422); });
  it('acknowledges exact retries without creating a second outcome and rejects changed replay', async () => { const key = 'synthetic-route-replay-key-0001'; const first = await post(request(body('seeker','replay'), key)); const replay = await post(request(body('seeker','replay'), key)); const changed = await post(request({ ...body('seeker','replay'), fullName: 'Changed' }, key)); expect(first.status).toBe(201); expect(replay.status).toBe(200); expect(changed.status).toBe(409); });
  it('records a fictional pharmacy interest, returns stable receipt on retry and rejects conflicting premises', async () => {
    const input = { ...body('provider_organization','pharmacy-pilot'), organizationName:'Fictional UP Pharmacy', organizationType:'PHARMACY', contactRole:'owner' };
    const key = 'wpn-synthetic-pharmacy-key-0001';
    const first = await post(request(input,key));
    const receipt = await first.json();
    expect(first.status).toBe(201);
    expect(receipt).toMatchObject({status:'received',correlationId:expect.any(String)});
    const retry = await post(request(input,key));
    expect(retry.status).toBe(200);
    expect((await retry.json()).correlationId).toBe(receipt.correlationId);
    expect((await post(request({...input,organizationName:'Second fictional premises'}))).status).toBe(409);
    expect(testStore.snapshot()).toHaveLength(1);
    expect(testStore.snapshot()[0]).toMatchObject({organizationType:'PHARMACY',privacyNoticeVersion:'synthetic-v1',marketingOptIn:false,status:'recorded'});
    expect(receipt).not.toHaveProperty('providerId');
    expect(receipt).not.toHaveProperty('publicationAuthorized');
  });
  it('enforces a public synthetic rate limit', async () => { let final = 0; for (let i=0;i<11;i+=1) final = (await post(request(body('seeker', `rate-${i}`)))).status; expect(final).toBe(429); });
  it('allows explicitly configured Vercel Preview collection while keeping production blocked', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(runtimeConfig(request(body('seeker', 'preview'))).production).toBe(false);
    vi.stubEnv('VERCEL_ENV', 'production');
    expect(runtimeConfig(request(body('seeker', 'prod'))).production).toBe(true);
  });
});
