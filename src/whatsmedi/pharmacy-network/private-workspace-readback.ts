/** Presentation of the existing owner-scoped synthetic API response.
 * Never issues an authorization, legal determination or public release. */
export type PrivateWorkspaceView={checkedAt:string;draft:null|{version:number;stockRows:number;observedAt:string;stockStatus:'draft_saved'|'review_required'};credentials:{verification:'pending_review'|'verified'|'suspended'|'unknown';lifecycle:'pending_credentials'|'pending_review'|'paused'|'unknown';credentials:{type:'drug_licence'|'pharmacist_registration';status:string}[]}};
const types=['drug_licence','pharmacist_registration'] as const;
const states=['not_submitted','pending_review','approved','rejected','correction_requested','expired','unknown'];
function object(v:unknown):Record<string,unknown>{
  if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid private workspace response');
  return v as Record<string,unknown>;
}
export function parsePrivateWorkspaceReadback(value:unknown):PrivateWorkspaceView{
  const r=object(value);
  if(r.source!=='synthetic_private_backend'||r.publicationAuthorized!==false||r.publication!=='not_published'||r.qr!=='not_issued'||r.billing!=='disabled'||r.regulatoryReadiness!=='not_assessed'||typeof r.checkedAt!=='string'||!Number.isFinite(Date.parse(r.checkedAt)))throw Error('Invalid private workspace response');
  const c=object(r.credentials);
  if(c.publicationAuthorized!==false||c.regulatoryReadiness!=='not_assessed'||!Array.isArray(c.credentials)||c.credentials.length!==2)throw Error('Invalid credential summary');
  if(c.verification!=='pending_review'&&c.verification!=='verified'&&c.verification!=='suspended'&&c.verification!=='unknown')throw Error('Invalid verification state');
  if(c.lifecycle!=='pending_credentials'&&c.lifecycle!=='pending_review'&&c.lifecycle!=='paused'&&c.lifecycle!=='unknown')throw Error('Invalid lifecycle state');
  const rows=c.credentials.map(object);
  const credentials=types.map(type=>{
    const matches=rows.filter(x=>x.type===type);
    if(matches.length!==1||typeof matches[0].status!=='string'||!states.includes(matches[0].status))throw Error('Invalid credential summary');
    return {type,status:matches[0].status};
  });
  let draft:PrivateWorkspaceView['draft']=null;
  if(r.draft!==null){
    const d=object(r.draft);
    if(typeof d.version!=='number'||!Number.isSafeInteger(d.version)||d.version<1||
      typeof d.stockRows!=='number'||!Number.isSafeInteger(d.stockRows)||d.stockRows<0||d.stockRows>10000||
      typeof d.observedAt!=='string'||!Number.isFinite(Date.parse(d.observedAt))||
      (d.stockStatus!=='draft_saved'&&d.stockStatus!=='review_required'))throw Error('Invalid draft summary');
    const age=Date.parse(r.checkedAt)-Date.parse(d.observedAt);
    if(age<0||(d.stockStatus==='draft_saved'&&(d.stockRows===0||age>=7*86400000)))throw Error('Inconsistent stock summary');
    draft={version:d.version,stockRows:d.stockRows,observedAt:d.observedAt,stockStatus:d.stockStatus};
  }
  return {checkedAt:r.checkedAt,draft,credentials:{verification:c.verification,lifecycle:c.lifecycle,credentials}};
}

export type OwnerReadinessItem = Readonly<{
  id: string; label: string; state: 'reviewed'|'pending'|'blocked'|'unknown'; detail: string;
}>;
export function projectOwnerReadiness(view: PrivateWorkspaceView) {
  const credential = (type: 'drug_licence'|'pharmacist_registration', label: string): OwnerReadinessItem => {
    const status=view.credentials.credentials.find(row=>row.type===type)?.status ?? 'unknown';
    return {id:type,label,state:status==='approved'?'reviewed':
      ['rejected','correction_requested','expired'].includes(status)?'blocked':
      status==='unknown'?'unknown':'pending',
      detail:status==='approved'?'Recorded document review approved; current legal validity not established.':status.replaceAll('_',' ')};
  };
  const verification=view.credentials.verification;
  const lifecycle=view.credentials.lifecycle;
  const age=view.draft?Date.parse(view.checkedAt)-Date.parse(view.draft.observedAt):null;
  const rows: OwnerReadinessItem[]=[
    {id:'registration',label:'Provider verification',state:verification==='suspended'||lifecycle==='paused'?'blocked':verification==='unknown'||lifecycle==='unknown'?'unknown':verification==='verified'?'reviewed':'pending',detail:'Recorded verification: '+verification.replaceAll('_',' ')+'; lifecycle: '+lifecycle.replaceAll('_',' ')},
    credential('drug_licence','Drug licence'),
    credential('pharmacist_registration','Pharmacist registration'),
    {id:'stock',label:'Stock observation',state:age===null?'pending':!Number.isFinite(age)||age<0||age>=7*86400000?'blocked':'pending',
      detail:!view.draft?'No saved draft':age===null||!Number.isFinite(age)||age<0?'Invalid observation':age>=7*86400000?'Observation needs refresh (provisional seven-day interval)':view.draft.stockRows===0?'Empty draft needs review':'Recent saved draft; independent review pending'},
    {id:'compliance',label:'Regulatory evidence',state:'blocked',detail:'Signed UP rules, lawful photograph disclosure and compliance review not established here.'},
    {id:'website',label:'Website publication',state:'blocked',detail:'Separate publication and consent approval required.'},
    {id:'qr',label:'Counter QR',state:'blocked',detail:'Approved public destination and issuance approval required.'},
    {id:'billing',label:'Billing',state:'blocked',detail:'Disabled in the controlled preview.'},
  ];
  return {checkedAt:view.checkedAt,rows,publicationAuthorized:false as const,regulatoryReadiness:'not_assessed' as const};
}
