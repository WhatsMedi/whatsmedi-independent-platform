'use client';
import { useRef, useState } from 'react';
type View={checkedAt:string;draft:null|{version:number;stockRows:number;observedAt:string;stockStatus:'draft_saved'|'review_required'};credentials:{credentials:{type:'drug_licence'|'pharmacist_registration';status:string}[]}};
const types=['drug_licence','pharmacist_registration'] as const;
const states=['not_submitted','pending_review','approved','rejected','correction_requested','expired','unknown'];
function object(v:unknown):Record<string,unknown>{
  if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid private workspace response');
  return v as Record<string,unknown>;
}
function parse(value:unknown):View{
  const r=object(value);
  if(r.source!=='synthetic_private_backend'||r.publicationAuthorized!==false||r.publication!=='not_published'||r.qr!=='not_issued'||r.billing!=='disabled'||r.regulatoryReadiness!=='not_assessed'||typeof r.checkedAt!=='string'||!Number.isFinite(Date.parse(r.checkedAt)))throw Error('Invalid private workspace response');
  const c=object(r.credentials);
  if(c.publicationAuthorized!==false||c.regulatoryReadiness!=='not_assessed'||!Array.isArray(c.credentials)||c.credentials.length!==2)throw Error('Invalid credential summary');
  const rows=c.credentials.map(object);
  const credentials=types.map(type=>{
    const matches=rows.filter(x=>x.type===type);
    if(matches.length!==1||typeof matches[0].status!=='string'||!states.includes(matches[0].status))throw Error('Invalid credential summary');
    return {type,status:matches[0].status};
  });
  let draft:View['draft']=null;
  if(r.draft!==null){
    const d=object(r.draft);
    if(typeof d.version!=='number'||!Number.isSafeInteger(d.version)||d.version<1||
      typeof d.stockRows!=='number'||!Number.isSafeInteger(d.stockRows)||d.stockRows<0||d.stockRows>10000||
      typeof d.observedAt!=='string'||!Number.isFinite(Date.parse(d.observedAt))||
      (d.stockStatus!=='draft_saved'&&d.stockStatus!=='review_required'))throw Error('Invalid draft summary');
    draft={version:d.version,stockRows:d.stockRows,observedAt:d.observedAt,stockStatus:d.stockStatus};
  }
  return {checkedAt:r.checkedAt,draft,credentials:{credentials}};
}
export function PrivateWorkspaceStatus({invalidated=false}: {invalidated?:boolean} = {}){
  const [view,setView]=useState<View|null>(null);
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState(invalidated ? 'Previous summary cleared. Refresh to read the current saved credential and stock-draft status.' : 'Connect to read current credential and stock-draft status from the private backend.');
  const lock=useRef(false);
  async function refresh(){
    if(lock.current)return;
    lock.current=true;setBusy(true);setView(null);setStatus('Checking both private stores…');
    try {
      const response=await fetch('/api/pharmacy/private-workspace',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000)});
      if(!response.ok)throw Error(response.status===401||response.status===403?'Authorised owner session with MFA required.':'Private backend unavailable or disabled.');
      setView(parse(await response.json()));
      setStatus('Both private stores responded. Refresh after submitting a new draft or credential.');
    }catch(e){setView(null);setStatus(e instanceof Error?e.message:'Backend status unavailable.');}
    finally{lock.current=false;setBusy(false);}
  }
  return <section className="space-y-3 rounded-2xl border border-[#d6e2f4] p-4" aria-label="Connected private workspace status">
    <h3 className="font-semibold text-[#112290]">Connected workspace status</h3>
    <p className="text-xs text-slate-600">Synthetic preview only. This is a readback, not independent verification or publication approval.</p>
    <button type="button" disabled={busy} onClick={()=>void refresh()} className="rounded-lg bg-[#1259ba] px-4 py-2 text-sm text-white disabled:opacity-50">{busy?'Checking…':view?'Refresh backend status':'Connect to private backend'}</button>
    <p role="status" aria-live="polite" className="text-sm">{status}</p>
    {view&&<><p className="text-xs text-slate-600">Last checked: {new Date(view.checkedAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p><dl className="grid gap-2 sm:grid-cols-2">
      {view.credentials.credentials.map(x=><div key={x.type} className="rounded-lg bg-[#eef5ff] p-3"><dt className="text-xs">{x.type==='drug_licence'?'Drug licence':'Pharmacist registration'}</dt><dd className="font-semibold">{x.status.replaceAll('_',' ')}</dd></div>)}
      <div className="rounded-lg bg-[#eef5ff] p-3"><dt className="text-xs">Private draft</dt><dd className="font-semibold">{view.draft?'Version '+view.draft.version:'Not saved'}</dd></div>
      <div className="rounded-lg bg-[#eef5ff] p-3"><dt className="text-xs">Stock observation</dt><dd className="font-semibold">{view.draft?view.draft.stockRows+' rows · '+view.draft.stockStatus.replaceAll('_',' '):'Not recorded'}</dd></div>
    </dl><p className="text-sm font-semibold">Website: not published · QR: not issued · Billing: disabled</p></>}
  </section>;
}
