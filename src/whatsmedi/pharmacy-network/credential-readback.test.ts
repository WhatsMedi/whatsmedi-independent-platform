import { describe, expect, it } from 'vitest';
import { projectPharmacyCredentials } from './credential-readback';
const base = { provider_type: 'PHARMACY', public_listing_enabled: false, regulated_services_enabled: false, verification_status: 'pending_review', lifecycle_state: 'pending_review', credentials: [] };
describe('canonical credential status readback', () => {
  it('returns missing credentials without asserting legal compliance', () => {
    const r = projectPharmacyCredentials(base);
    expect(r.credentials).toEqual([{type:'drug_licence',status:'not_submitted'},{type:'pharmacist_registration',status:'not_submitted'}]);
    expect(r.regulatoryReadiness).toBe('not_assessed');
    expect(r.publicationAuthorized).toBe(false);
  });
  it('projects only permitted states, never private evidence', () => {
    const r = projectPharmacyCredentials({...base,credentials:[{credential_type:'drug_licence',status:'verified',private_reference:'SECRET'},{credential_type:'pharmacist_registration',status:'rejected',reviewer_reason:'PRIVATE'},{credential_type:'other',status:'verified'}]});
    expect(r.credentials.map(x=>x.status)).toEqual(['verified','rejected']);
    expect(JSON.stringify(r)).not.toMatch(/SECRET|PRIVATE/);
  });
  it('fails closed on non-pharmacy, enabled or unknown gates', () => {
    for(const patch of [{provider_type:'DOCTOR'},{public_listing_enabled:true},{regulated_services_enabled:true},{regulated_services_enabled:undefined}]) expect(()=>projectPharmacyCredentials({...base,...patch})).toThrow('CONTROLLED_PHARMACY_REQUIRED');
  });
  it('treats duplicate, malformed and unsupported credential states as unknown', () => {
    const record={credential_type:'drug_licence',status:'verified'};
    expect(projectPharmacyCredentials({...base,credentials:[record,record]}).credentials[0].status).toBe('unknown');
    expect(projectPharmacyCredentials({...base,credentials:null}).credentials[0].status).toBe('unknown');
    expect(projectPharmacyCredentials({...base,credentials:[{...record,status:'unexpected'}]}).credentials[0].status).toBe('unknown');
  });
  it('does not authorize publication even for a verified provider', () => {
    expect(projectPharmacyCredentials({...base,verification_status:'verified',lifecycle_state:'paused'})).toMatchObject({verification:'verified',lifecycle:'paused',publicationAuthorized:false});
  });
});
