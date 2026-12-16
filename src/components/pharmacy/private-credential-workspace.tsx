'use client';
import { useRef, useState, type FormEvent } from 'react';
import type { PharmacyCredentialReadback } from '@/whatsmedi/pharmacy-network/credential-readback';

const endpoint='/api/pharmacy/private-credentials';
const types=['drug_licence','pharmacist_registration'] as const;
const labels={drug_licence:'Drug licence / औषधि लाइसेंस',pharmacist_registration:'Pharmacist registration / फार्मासिस्ट पंजीकरण'};
const states=['not_submitted','pending_review','approved','rejected','correction_requested','expired','unknown'];
function parse(value:unknown):PharmacyCredentialReadback {
  if(!value||typeof value!=='object')throw Error('Invalid response');
  const r=value as {publicationAuthorized?:unknown;credentials?:PharmacyCredentialReadback};
  const c=r.credentials;
  if(r.publicationAuthorized!==false||!c||c.publicationAuthorized!==false||c.regulatoryReadiness!=='not_assessed'||
    !Array.isArray(c.credentials)||c.credentials.length!==2||!types.every(type=>c.credentials.filter(x=>x.type===type&&states.includes(x.status)).length===1))throw Error('Invalid credential response');
  return c;
}
export function PrivateCredentialWorkspace({onStatusInvalidated}: {onStatusInvalidated?:()=>void} = {}){
  const [view,setView]=useState<PharmacyCredentialReadback|null>(null);
  const [busy,setBusy]=useState(false);
  const [type,setType]=useState<typeof types[number]>('drug_licence');
  const [file,setFile]=useState<File|null>(null);
  const [confirmed,setConfirmed]=useState(false);
  const [status,setStatus]=useState('Connect the restricted credential workspace to review saved evidence.');
  const [epoch,setEpoch]=useState(0);
  const lock=useRef(false);
  const clear=()=>{setFile(null);setConfirmed(false);setEpoch(v=>v+1);};
  async function read(){
    const r=await fetch(endpoint,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(15000)});
    if(!r.ok){setView(null);clear();throw Error(r.status===401||r.status===403?'Owner session with MFA required.':'Credential workspace unavailable in this environment.');}
    setView(parse(await r.json()));
  }
  async function connect(){
    if(lock.current)return;
    lock.current=true;setBusy(true);onStatusInvalidated?.();
    try{await read();setStatus('Credential review states loaded.');}catch(e){setView(null);clear();setStatus(e instanceof Error?e.message:'Readback unavailable.');}
    finally{lock.current=false;setBusy(false);onStatusInvalidated?.();}
  }
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(lock.current||!view||!file||!confirmed)return;
    if(file.size<4||file.size>5*1024*1024||!['application/pdf','image/png','image/jpeg'].includes(file.type)){setStatus('Choose a fictional PDF, PNG or JPEG up to 5 MB.');return;}
    lock.current=true;setBusy(true);onStatusInvalidated?.();setStatus('Submitting private fixture…');
    try{
      const form=new FormData();form.set('credentialType',type);form.set('file',file);form.set('fictional','yes');
      const r=await fetch(endpoint,{method:'POST',body:form,credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(30000)});
      if(!r.ok){clear();setView(null);setStatus(r.status===401||r.status===403?'Owner session with MFA required.':'Submission not confirmed. Reconnect and check the current review status before retrying.');return;}
      const body:unknown=await r.json();
      if(r.status!==201||!body||typeof body!=='object'||(body as {submissionRecorded?:unknown}).submissionRecorded!==true||(body as {publicationAuthorized?:unknown}).publicationAuthorized!==false)throw Error('Unconfirmed receipt');
      clear();
      try{await read();setStatus('Private submission recorded. Independent review is still required.');}
      catch{setView(null);setStatus('Submission recorded, but updated status unavailable. Reconnect to review it.');}
    }catch{clear();setView(null);setStatus('Submission outcome unknown. Reconnect before retrying; do not submit duplicates.');}
    finally{lock.current=false;setBusy(false);onStatusInvalidated?.();}
  }
  return <section aria-label="Private pharmacy credential workspace" className="space-y-4 rounded-2xl border border-[#d6e2f4] p-4">
    <header><p className="text-xs font-semibold text-[#1259ba]">WhatsMedi Pharmacy Network™</p><h3 className="mt-1 text-lg font-semibold text-[#112290]">Drug licence and pharmacist credentials</h3><p className="mt-1 text-sm text-slate-600">Restricted preview. Use fictional evidence only. Do not upload real licences, photographs, identity documents or patient information.</p></header>
    <button type="button" disabled={busy} onClick={()=>void connect()} className="rounded-lg border border-[#1259ba] px-4 py-2 text-sm text-[#1259ba] disabled:opacity-50">{view?'Refresh review states':'Connect private credential workspace'}</button>
    <p role="status" aria-live="polite" className="text-sm">{status}</p>
    {view&&<><ul className="grid gap-2 sm:grid-cols-2">{view.credentials.map(row=><li key={row.type} className="rounded-lg bg-[#eef5ff] p-3 text-sm"><b>{labels[row.type]}</b><p>{row.status.replaceAll('_',' ')}</p></li>)}</ul><form onSubmit={submit} className="grid gap-3">
      <fieldset disabled={busy} className="grid gap-3">
        <label className="grid gap-1 text-sm">Credential type<select value={type} onChange={e=>{if(e.target.value==='drug_licence'||e.target.value==='pharmacist_registration')setType(e.target.value);clear();}} className="rounded-lg border p-2">{types.map(t=><option key={t} value={t}>{labels[t]}</option>)}</select></label>
        <label className="grid gap-1 text-sm">Fictional credential file (maximum 5 MB)<input key={epoch} type="file" required accept=".pdf,.png,.jpg,.jpeg" onChange={e=>{setFile(e.target.files?.[0]??null);setConfirmed(false);}} /></label>
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I confirm that this is fictional evidence and not a real credential.</label>
        <button type="submit" disabled={busy||!confirmed||!file} className="rounded-lg bg-[#1259ba] px-4 py-2 text-sm text-white disabled:opacity-50">Submit private fixture for review</button>
      </fieldset></form></>}
    <p className="text-xs text-slate-600">Credential status does not establish regulatory compliance or authorize website publication. Pharmacist photograph disclosure requires a separate reviewed workflow.</p>
  </section>;
}
