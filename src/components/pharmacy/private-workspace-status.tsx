'use client';
import { useRef, useState } from 'react';
import { parsePrivateWorkspaceReadback, projectOwnerReadiness, type PrivateWorkspaceView } from '@/whatsmedi/pharmacy-network/private-workspace-readback';
export function PrivateWorkspaceStatus({invalidated=false}: {invalidated?:boolean} = {}){
  const [view,setView]=useState<PrivateWorkspaceView|null>(null);
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState(invalidated ? 'Previous summary cleared. Refresh to read the current saved credential and stock-draft status.' : 'Connect to read current credential and stock-draft status from the private backend.');
  const lock=useRef(false);
  async function refresh(){
    if(lock.current)return;
    lock.current=true;setBusy(true);setView(null);setStatus('Checking both private stores…');
    try {
      const response=await fetch('/api/pharmacy/private-workspace',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000)});
      if(!response.ok)throw Error(response.status===401||response.status===403?'Authorised owner session with MFA required.':'Private backend unavailable or disabled.');
      setView(parsePrivateWorkspaceReadback(await response.json()));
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
    </dl><section aria-label="Pharmacy readiness evidence" className="space-y-2 rounded-xl border p-3">
      <h4 className="font-semibold text-[#112290]">Compliance &amp; publication blockers</h4>
      <p className="text-xs text-slate-600">Owner-scoped evidence at last refresh. Recorded review is not legal compliance or publication approval.</p>
      <ul className="space-y-2">{projectOwnerReadiness(view).rows.map(item=><li key={item.id} className="rounded-lg border p-2 text-sm"><b>{item.label}</b> · {item.state}<p className="text-xs text-slate-600">{item.detail}</p></li>)}</ul>
    </section><p className="text-sm font-semibold">Website: not published · QR: not issued · Billing: disabled</p></>}
  </section>;
}
