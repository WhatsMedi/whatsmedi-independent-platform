import { describe, expect, it } from 'vitest';
import { projectPharmacyManagementBrief, type PharmacyReportEvidence } from './management-brief';
const a='10000000-0000-4000-8000-000000000001',b='10000000-0000-4000-8000-000000000002';
const end='2026-12-16T10:00:00.000Z';
const readback={
 source:'synthetic_private_backend',checkedAt:end,publicationAuthorized:false,publication:'not_published',qr:'not_issued',billing:'disabled',regulatoryReadiness:'not_assessed',
 credentials:{verification:'verified',lifecycle:'pending_review',publicationAuthorized:false,regulatoryReadiness:'not_assessed',credentials:[{type:'drug_licence',status:'approved'},{type:'pharmacist_registration',status:'approved'}]},
 draft:{version:1,stockRows:1,observedAt:'2026-12-15T10:00:00.000Z',stockStatus:'draft_saved'},
};
const evidence:PharmacyReportEvidence={kind:'synthetic',roster:[a,b],rosterApprovalRef:'fixture-approval',coverageThrough:end,
 observations:[{accountId:a,readback},{accountId:b,readback:{...readback,draft:null}}]};
describe('pharmacy management brief projection',()=>{
 it('aggregates complete scoped synthetic evidence without exporting identifiers or treating review as compliance',()=>{
  const r=projectPharmacyManagementBrief(end,evidence);
  expect(r).toMatchObject({evidenceStatus:'SYNTHETIC',counts:{pharmacies:2,providerVerificationRecorded:2,bothCredentialsReviewed:2,stockDraftSaved:1,stockRefreshOrReviewRequired:1,publicationBlocked:2},acquisition:null,serviceDelivery:null,releaseAuthorized:false});
  expect(r.gaps).toContainEqual(expect.objectContaining({category:'stock',affectedPharmacies:1,proposedOwner:'Pharmacy Operations'}));
  expect(JSON.stringify(r)).not.toContain(a);
  expect(JSON.stringify(r)).not.toContain(b);
 });
 it('rejects incomplete, duplicate or unauthorized scope without reporting zeros',()=>{
  for(const e of [null,{...evidence,rosterApprovalRef:''},{...evidence,observations:evidence.observations.slice(0,1)},{...evidence,roster:[a,a]},
    {...evidence,observations:[evidence.observations[0],evidence.observations[0]]},{...evidence,roster:[a,'10000000-0000-4000-8000-000000000003']}]){
   expect(projectPharmacyManagementBrief(end,e)).toMatchObject({evidenceStatus:'UNVERIFIED',counts:null,gaps:[],releaseAuthorized:false});
  }
 });
 it('rejects stale or contradictory readback and missing cutoff coverage',()=>{
  for(const e of [{...evidence,coverageThrough:'2026-12-16T09:00:00.000Z'},
    {...evidence,observations:[{accountId:a,readback:{...readback,checkedAt:'2026-12-15T10:00:00.000Z'}},evidence.observations[1]]},
    {...evidence,observations:[{accountId:a,readback:{...readback,publicationAuthorized:true}},evidence.observations[1]]}]){
   expect(projectPharmacyManagementBrief(end,e).counts).toBeNull();
  }
 });
 it('rechecks stock age at the cutoff rather than assuming a recent report means recent stock',()=>{
  const r=projectPharmacyManagementBrief(end,{...evidence,observations:[{accountId:a,readback:{...readback,checkedAt:'2026-12-16T09:00:00.000Z',draft:{...readback.draft,observedAt:'2026-12-09T10:00:00.000Z'}}},evidence.observations[1]]});
  expect(r.counts).toMatchObject({stockDraftSaved:0,stockRefreshOrReviewRequired:2});
 });
 it('distinguishes an explicitly covered empty scope from missing evidence',()=>{
  expect(projectPharmacyManagementBrief(end,{...evidence,roster:[],observations:[]}).counts?.pharmacies).toBe(0);
  expect(projectPharmacyManagementBrief(end,null).counts).toBeNull();
 });
});
