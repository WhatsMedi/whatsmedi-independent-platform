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
    const r = projectPharmacyCredentials({...base,credentials:[{credential_type:'drug_licence',status:'pending_review',review_status:'approved',private_reference:'SECRET'},{credential_type:'pharmacist_registration',status:'pending_review',review_status:'rejected',reviewer_reason:'PRIVATE'},{credential_type:'other',status:'verified'}],documents:[{credential_type:'drug_licence',status:'approved'},{credential_type:'pharmacist_registration',status:'rejected'}]});
    expect(r.credentials.map(x=>x.status)).toEqual(['approved','rejected']);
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
  it('requires matching independent document review and does not infer approval from a reference',()=>{
    const row={credential_type:'drug_licence',status:'verified',review_status:'approved'};
    const document={credential_type:'drug_licence',status:'approved'};
    expect(projectPharmacyCredentials({...base,credentials:[row]}).credentials[0].status).toBe('unknown');
    expect(projectPharmacyCredentials({...base,credentials:[row],documents:[document,document]}).credentials[0].status).toBe('unknown');
    expect(projectPharmacyCredentials({...base,credentials:[{credential_type:'drug_licence',status:'verified'}],documents:[document]}).credentials[0].status).toBe('unknown');
    expect(projectPharmacyCredentials({...base,credentials:[row],documents:[{...document,status:'superseded'},document]}).credentials[0].status).toBe('approved');
    expect(projectPharmacyCredentials({...base,credentials:[{...row,review_status:'correction_requested'}],documents:[{...document,status:'correction_requested'}]}).credentials[0].status).toBe('correction_requested');
    expect(projectPharmacyCredentials({...base,credentials:[{...row,review_status:'expired'}],documents:[{...document,status:'expired'}]}).credentials[0].status).toBe('expired');
  });

});
