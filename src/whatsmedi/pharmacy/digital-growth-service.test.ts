import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { DigitalGrowthService, profileFromActivation, privateStorefrontPreview, type DigitalGrowthSettings, type DigitalGrowthStore, type PharmacyGrowthProfile } from './digital-growth-service';
import { createOperationalDatabase } from '@/whatsmedi/operations/testing/database';
import { authorizeAccountAccess } from '@/whatsmedi/operations/account-authorization';
import { pharmacyHostPath } from './host-routing';
import { pharmacyIdentity } from './identity';
import { isOpenNow } from './directory';

class MemoryGrowthStore implements DigitalGrowthStore {
  settings = new Map<string, DigitalGrowthSettings>();
  pauses: string[] = [];
  async read(profile: PharmacyGrowthProfile) { return this.settings.get(profile.providerId) ?? null; }
  async save(profile: PharmacyGrowthProfile, settings: DigitalGrowthSettings) { this.settings.set(profile.providerId, settings); }
  async pause(profile: PharmacyGrowthProfile, _correlationId: string, reason: string) { this.pauses.push(`${profile.providerId}:${reason}`); }
}

async function fixtureActor() {
  const fixture = await createOperationalDatabase();
  const accountId = randomUUID();
  const userId = randomUUID();
  await fixture.sql().query("insert into auth.users values($1,$2,now())", [userId, '919999000111']);
  await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [accountId, userId]);
  await fixture.sql().query("insert into profiles values($1,$2,'owner')", [userId, accountId]);
  return { fixture, accountId, actor: await authorizeAccountAccess(fixture.db, { userId, minimumRole: 'agent' }) };
}

describe('Pharmacy B2.1 digital-growth adapter', () => {
  it('executes verified-pharmacy profile, settings, private link, pause and non-destructive offboarding', async () => {
    const { fixture, accountId, actor } = await fixtureActor();
    try {
      const profile: PharmacyGrowthProfile = { accountId, providerId: randomUUID(), providerType: 'PHARMACY', privatePresencePath: `/provider/${randomUUID()}`, verificationStatus: 'verified', lifecycleState: 'pending_review', publicListingEnabled: false, regulatedServicesEnabled: false };
      const store = new MemoryGrowthStore();
      const service = new DigitalGrowthService(store, 'http://localhost:3111');
      await expect(service.configure(actor, profile, { enabledServices: ['local_presence', 'business_hours'], businessHours: '09:00-18:00', profileSummary: 'Synthetic Pharmacy — offline fixture only' }, 'growth-config-1')).resolves.toMatchObject({ requiresAuthentication: true, publicListingEnabled: false, regulatedServicesEnabled: false });
      await expect(service.privateLink(actor, profile)).resolves.toEqual({ privateProfileUrl: 'http://localhost:3111/pharmacy/partner', requiresAuthentication: true, publicListingEnabled: false });
      await expect(service.pause(actor, profile, 'growth-pause-1', 'Synthetic safety pause')).resolves.toMatchObject({ lifecycleState: 'paused', auditAction: 'pharmacy.digital_growth.paused' });
      await expect(service.offboard(actor, profile, 'growth-exit-1', 'Synthetic owner exit')).resolves.toMatchObject({ offboarding: 'non_destructive_pause', publicListingEnabled: false, regulatedServicesEnabled: false });
      expect(store.pauses).toHaveLength(2);
    } finally { await fixture.close(); }
  }, 30000);

  it('fails closed for wrong tenant, non-pharmacy, missing verification, pause and every unsupported service', async () => {
    const { fixture, accountId, actor } = await fixtureActor();
    try {
      const service = new DigitalGrowthService(new MemoryGrowthStore(), 'http://localhost:3111');
      const base: PharmacyGrowthProfile = { accountId, providerId: randomUUID(), providerType: 'PHARMACY', privatePresencePath: `/provider/${randomUUID()}`, verificationStatus: 'verified', lifecycleState: 'pending_review', publicListingEnabled: false, regulatedServicesEnabled: false };
      await expect(service.configure(actor, { ...base, accountId: randomUUID() }, { enabledServices: [] }, 'wrong-tenant')).rejects.toThrow(/Cross-account/);
      await expect(service.configure(actor, { ...base, providerType: 'DOCTOR' }, { enabledServices: [] }, 'wrong-category')).rejects.toThrow(/Pharmacy provider/);
      await expect(service.configure(actor, { ...base, verificationStatus: 'pending_review' }, { enabledServices: [] }, 'unverified')).rejects.toThrow(/Independent pharmacy verification/);
      await expect(service.configure(actor, { ...base, lifecycleState: 'paused' }, { enabledServices: [] }, 'paused')).rejects.toThrow(/Paused pharmacy/);
      for (const serviceName of ['prescription_upload', 'medicine_order', 'catalogue', 'checkout', 'payment', 'invoice', 'delivery', 'whatsapp_message', 'public_listing'])
        await expect(service.configure(actor, base, { enabledServices: [serviceName] }, `deny-${serviceName}`)).rejects.toThrow(/Unsupported digital-growth service/);
    } finally { await fixture.close(); }
  }, 30000);

  it('keeps host routing, private profile identity, and directory helpers outside public activation', () => {
    expect(pharmacyHostPath('partner.whatsmedi.com', '/')).toBe('/pharmacy/partner');
    expect(pharmacyHostPath('admin.whatsmedi.com', '/')).toBeNull();
    expect(pharmacyHostPath('partner.whatsmedi.com', '/api/pharmacy/digital-growth')).toBeNull();
    const id = pharmacyIdentity({ id: randomUUID(), accountId: randomUUID(), providerId: randomUUID(), qrId: randomUUID(), localityCode: 'GNW', sequence: 1, slug: 'synthetic-pharmacy', privatePartnerOrigin: 'http://localhost:3111' });
    expect(id.url).toBe('http://localhost:3111/pharmacy/partner');
    expect(id.url).not.toContain('synthetic-pharmacy');
    expect(() => pharmacyIdentity({ ...id, localityCode: 'GNW', sequence: 2, privatePartnerOrigin: 'http://example.test' })).toThrow(/Trusted private partner origin/);
    expect(isOpenNow('09:00-18:00', new Date('2026-10-16T06:00:00.000Z'))).toBe(true);
  });
});

describe('Pharmacy activation projection release evidence', () => {
  const status = {
    provider_id: 'synthetic-provider', provider_type: 'PHARMACY',
    private_presence_path: '/provider/synthetic',
    verification_status: 'verified', lifecycle_state: 'pending_review',
    public_listing_enabled: false, regulated_services_enabled: false,
  };
  it('preserves explicit boolean release flags', () => {
    expect(profileFromActivation(status)).toMatchObject({
      publicListingEnabled: false, regulatedServicesEnabled: false,
    });
    expect(profileFromActivation({ ...status, public_listing_enabled: true, regulated_services_enabled: true }))
      .toMatchObject({ publicListingEnabled: true, regulatedServicesEnabled: true });
  });
  it('rejects absent, null, string and numeric release evidence', () => {
    for (const key of ['public_listing_enabled', 'regulated_services_enabled']) {
      for (const value of [undefined, null, 'false', 'true', 0, 1]) {
        expect(() => profileFromActivation({ ...status, [key]: value }))
          .toThrow(/Explicit pharmacy release gate evidence required/);
      }
    }
  });
});

describe('Private pharmacy storefront preview', () => {
  const profile: PharmacyGrowthProfile = {
    accountId: 'synthetic-account', providerId: 'synthetic-provider',
    providerType: 'PHARMACY', privatePresencePath: '/provider/synthetic',
    verificationStatus: 'verified', lifecycleState: 'pending_review',
    publicListingEnabled: false, regulatedServicesEnabled: false,
  };
  const settings: DigitalGrowthSettings = {
    enabledServices: ['local_presence'], businessHours: '09:00-18:00',
    profileSummary: 'Synthetic pharmacy description',
  };
  it('projects only saved non-clinical settings into a private preview', () => {
    expect(privateStorefrontPreview(profile, settings)).toEqual({
      state: 'private_preview', businessHours: '09:00-18:00',
      profileSummary: 'Synthetic pharmacy description', publicListingEnabled: false,
    });
  });
  it('denies missing verification, paused state and unsaved settings', () => {
    expect(privateStorefrontPreview({...profile, verificationStatus:'pending_review'},settings)).toEqual({state:'unavailable',reason:'verification_required'});
    expect(privateStorefrontPreview({...profile, lifecycleState:'paused'},settings)).toEqual({state:'unavailable',reason:'lifecycle_unavailable'});
    expect(privateStorefrontPreview(profile,null)).toEqual({state:'unavailable',reason:'settings_not_saved'});
    expect(privateStorefrontPreview(profile,{...settings,enabledServices:[]})).toEqual({state:'unavailable',reason:'local_presence_disabled'});
  });
  it('denies conflicting public and regulated release gates', () => {
    for (const flags of [{publicListingEnabled:true},{regulatedServicesEnabled:true}])
      expect(privateStorefrontPreview({...profile,...flags},settings)).toEqual({state:'unavailable',reason:'release_gate_conflict'});
  });
});
