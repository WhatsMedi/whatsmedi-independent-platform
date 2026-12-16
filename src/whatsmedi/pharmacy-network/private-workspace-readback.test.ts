import { describe, expect, it } from 'vitest';
import { parsePrivateWorkspaceReadback, projectOwnerReadiness } from './private-workspace-readback';
const checkedAt='2026-12-16T10:00:00.000Z';
const fixture={
  source:'synthetic_private_backend',checkedAt,publicationAuthorized:false,publication:'not_published',qr:'not_issued',billing:'disabled',regulatoryReadiness:'not_assessed',
  credentials:{verification:'verified',lifecycle:'pending_review',publicationAuthorized:false,regulatoryReadiness:'not_assessed',credentials:[{type:'drug_licence',status:'approved'},{type:'pharmacist_registration',status:'pending_review'}]},
  draft:{version:1,stockRows:2,observedAt:'2026-12-15T10:00:00.000Z',stockStatus:'draft_saved'},
};
describe('owner-scoped pharmacy readiness readback',()=>{
  it('distinguishes document review from legal compliance and never enables publication',()=>{
    const r=projectOwnerReadiness(parsePrivateWorkspaceReadback(fixture));
    expect(r.rows).toHaveLength(8);
    expect(r.rows.find(x=>x.id==='drug_licence')?.state).toBe('reviewed');
    expect(r.rows.find(x=>x.id==='pharmacist_registration')?.state).toBe('pending');
    expect(r.rows.find(x=>x.id==='stock')?.state).toBe('pending');
    for(const id of ['compliance','website','qr','billing']) expect(r.rows.find(x=>x.id===id)?.state).toBe('blocked');
    expect(r).toMatchObject({publicationAuthorized:false,regulatoryReadiness:'not_assessed'});
  });
  it('marks stale stock as blocked and handles an empty draft without inventing evidence',()=>{
    const stale=projectOwnerReadiness(parsePrivateWorkspaceReadback({...fixture,draft:{...fixture.draft,observedAt:'2026-12-09T10:00:00.000Z',stockStatus:'review_required'}}));
    expect(stale.rows.find(x=>x.id==='stock')?.state).toBe('blocked');
    expect(projectOwnerReadiness(parsePrivateWorkspaceReadback({...fixture,draft:null})).rows.find(x=>x.id==='stock')?.detail).toBe('No saved draft');
  });
  it('rejects contradictory release, duplicate credentials and inconsistent stock observations',()=>{
    for(const value of [
      {...fixture,publicationAuthorized:true},
      {...fixture,credentials:{...fixture.credentials,credentials:[fixture.credentials.credentials[0],fixture.credentials.credentials[0]]}},
      {...fixture,draft:{...fixture.draft,observedAt:'2026-12-17T10:00:00.000Z'}},
      {...fixture,draft:{...fixture.draft,observedAt:'2026-12-09T10:00:00.000Z'}},
      {...fixture,draft:{...fixture.draft,stockRows:0}},
    ]) expect(()=>parsePrivateWorkspaceReadback(value)).toThrow();
  });
  it('does not copy raw private metadata and treats suspended verification as blocked',()=>{
    const v=parsePrivateWorkspaceReadback({...fixture,credentials:{...fixture.credentials,verification:'suspended',documents:['PRIVATE FIXTURE']},draft:{...fixture.draft,raw:'PRIVATE FIXTURE'}});
    const r=projectOwnerReadiness(v);
    expect(r.rows.find(x=>x.id==='registration')?.state).toBe('blocked');
    expect(JSON.stringify({v,r})).not.toContain('PRIVATE FIXTURE');
  });
});
