import { parsePrivateWorkspaceReadback, projectOwnerReadiness } from './private-workspace-readback';

/** Offline aggregate only. The caller MUST independently resolve an approved
 * management roster and authorize every account read. Neither this contract
 * nor any supplied roster establishes a management permission. No I/O. */
export type PharmacyReportEvidence = Readonly<{
  kind:'synthetic'|'verified';
  roster: readonly string[];
  rosterApprovalRef: string;
  coverageThrough: string;
  observations: readonly Readonly<{accountId:string;readback:unknown}>[];
}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const day=86400000;
const cutoff=(value:string)=>{
  const n=Date.parse(value);
  if(!Number.isFinite(n)||new Date(n).toISOString()!==value)throw Error('Invalid report time');
  return n;
};
const owners = {
  identity:'Provider Operations',
  credentials:'Compliance Operations',
  stock:'Pharmacy Operations',
  regulatory:'Compliance Operations',
  publication:'Release Governance',
} as const;

export function projectPharmacyManagementBrief(end:string,evidence:PharmacyReportEvidence|null){
  const now=cutoff(end);
  const window={start:new Date(now-day).toISOString(),end};
  const unavailable=(reason:string)=>({
    window,evidenceStatus:'UNVERIFIED' as const,reason,counts:null,gaps:[],
    acquisition:null,serviceDelivery:null,releaseAuthorized:false as const,
  });
  if(!evidence||!['synthetic','verified'].includes(evidence.kind)||
    typeof evidence.rosterApprovalRef!=='string'||!evidence.rosterApprovalRef.trim()||
    evidence.roster.length>10000)return unavailable('Approved scope and source coverage required');
  try{
    if(cutoff(evidence.coverageThrough)!==now)return unavailable('Report cutoff coverage unavailable');
    const ids=new Set(evidence.roster);
    if(ids.size!==evidence.roster.length||evidence.roster.some(id=>!uuid.test(id))||
      evidence.observations.length!==ids.size)return unavailable('Incomplete or duplicate roster evidence');
    const seen=new Set<string>();
    const counts={pharmacies:ids.size,providerVerificationRecorded:0,bothCredentialsReviewed:0,
      stockDraftSaved:0,stockRefreshOrReviewRequired:0,publicationBlocked:0};
    const totals={identity:0,credentials:0,stock:0,regulatory:0,publication:0};
    for(const observation of evidence.observations){
      if(!ids.has(observation.accountId)||seen.has(observation.accountId))return unavailable('Out-of-scope or duplicate observation');
      seen.add(observation.accountId);
      const view=parsePrivateWorkspaceReadback(observation.readback);
      const checked=cutoff(view.checkedAt);
      if(checked>now||now-checked>=day)return unavailable('Stale or future pharmacy readback');
      const rows=projectOwnerReadiness(view).rows;
      const state=(id:string)=>rows.find(row=>row.id===id)?.state;
      if(state('registration')==='reviewed')counts.providerVerificationRecorded++;
      else totals.identity++;
      if(state('drug_licence')==='reviewed'&&state('pharmacist_registration')==='reviewed')counts.bothCredentialsReviewed++;
      else totals.credentials++;
      const observed=view.draft?cutoff(view.draft.observedAt):null;
      // Evaluate stock freshness at report cutoff, not the earlier readback.
      if(view.draft?.stockStatus==='draft_saved'&&observed!==null&&now-observed<7*day&&now>=observed)counts.stockDraftSaved++;
      else {counts.stockRefreshOrReviewRequired++;totals.stock++;}
      totals.regulatory++;
      totals.publication++;
      counts.publicationBlocked++;
    }
    const gaps=(Object.keys(totals) as (keyof typeof totals)[]).filter(key=>totals[key]>0).map(key=>({
      category:key,affectedPharmacies:totals[key],proposedOwner:owners[key],
      status:'review_required' as const,
      nextAction:({
        identity:'Reconcile provider verification evidence.',
        credentials:'Review missing or unresolved credential evidence independently.',
        stock:'Obtain and review a current stock observation.',
        regulatory:'Verify signed rules and lawful disclosure requirements.',
        publication:'Retain release hold until separate approval.',
      })[key],
    }));
    return {window,evidenceStatus:evidence.kind==='synthetic'?'SYNTHETIC' as const:'SOURCE_DECLARED_VERIFIED' as const,
      reason:null,counts,gaps,acquisition:null,serviceDelivery:null,releaseAuthorized:false as const};
  }catch{return unavailable('Invalid or contradictory pharmacy evidence');}
}
