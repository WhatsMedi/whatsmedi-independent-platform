'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { availableEditorActions, parseEditorState, type EditorState, type PublicationAction } from '@/whatsmedi/provider-experience/publication-editor-model';

import { PROFILE_DETAIL_FIELDS, validateProfileDetails, sameProfileDetails, type ProfileDetails } from '@/whatsmedi/provider-experience/profile-detail-contract';

import { SeekerProfilePreview } from '@/whatsmedi/provider-experience/seeker-profile-preview';

export function PublicationEditor({ providerId, organisationName }: {providerId:string;organisationName:string}) {
  const [draft,setDraft] = useState<EditorState|null>(null);
  const [name,setName] = useState(organisationName);
  const [details,setDetails] = useState<ProfileDetails>({});
  const [confirmed,setConfirmed] = useState(false);
  const [reconciled,setReconciled] = useState(false);
  const [busy,setBusy] = useState(false);
  const [status,setStatus] = useState('Loading private draft…');
  const running=useRef(false);
  const endpoint='/api/provider/publication';
  const read=useCallback(async (signal?:AbortSignal)=>{
    const response=await fetch(endpoint+'?providerId='+encodeURIComponent(providerId),{cache:'no-store',signal});
    if(!response.ok) throw new Error('Private draft unavailable.');
    const json=await response.json();
    const next=parseEditorState(json.data);
    if(!next) throw new Error('Unexpected draft response.');
    if(signal?.aborted) return;
    setDraft(next);setName(next.fields?.displayName ?? organisationName);setDetails(next.details ?? {});
    setConfirmed(false);setReconciled(true);setStatus('Current saved revision loaded.');
  },[providerId,organisationName]);
  useEffect(()=>{
    const controller=new AbortController();
    void read(controller.signal).catch(()=>{if(!controller.signal.aborted){setReconciled(false);setStatus('Private draft unavailable. Refresh before continuing.');}});
    return ()=>controller.abort();
  },[read]);
  async function refresh(){
    if(running.current)return;
    running.current=true;setBusy(true);setReconciled(false);
    try {await read();} catch {setStatus('Could not refresh. No changes submitted.');}
    finally {running.current=false;setBusy(false);}
  }
  async function submit(action:PublicationAction){
    if(running.current || !draft || !availableEditorActions(draft,reconciled).includes(action))return;
    if((action==='consent'||action==='approve')&&!confirmed)return;
    running.current=true;setBusy(true);setReconciled(false);setConfirmed(false);
    try{
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        providerId,action,expectedRevision:draft.revision,...(action==='save'?{displayName:name,details}:{}),
      })});
      if(!response.ok) throw new Error('Command not confirmed.');
      await read();
      setStatus('Saved state reloaded from the server. Public listing remains disabled.');
    }catch{
      setStatus('Outcome not confirmed. Refresh the saved revision before submitting another command. Do not retry automatically.');
    }finally{running.current=false;setBusy(false);}
  }
  const dirty = name !== draft?.fields?.displayName || !sameProfileDetails(details,draft?.details ?? {});
  const actions=availableEditorActions(draft,reconciled);
  const can=(action:PublicationAction)=>!busy&&actions.includes(action);
  return <section className="space-y-4 rounded-2xl border bg-white p-6" aria-label="Private provider website editor">
    <div><p className="text-xs font-semibold text-blue-800">Development only · not published</p><h2 className="mt-1 text-xl font-semibold">Provider website editor</h2><p className="mt-2 text-sm text-slate-600">Prepare your practice identity, service information and visiting details for independent review. No website, QR or visiting card is issued by this editor.</p></div>
    <div className="rounded-xl bg-slate-50 p-4"><p className="text-sm">Saved revision: {draft?.revision ?? '—'} · {draft?.state.replaceAll('_',' ') ?? 'unavailable'}</p><p className="text-sm">Session mode: {draft?.mode ?? 'unavailable'}</p><h3 className="mt-3 text-lg font-semibold">{draft?.fields?.displayName ?? 'No saved profile'}</h3>{draft?.fields && <p className="text-sm">{draft.fields.providerType.toLowerCase()}</p>}{draft?.details && <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">{PROFILE_DETAIL_FIELDS.map(([key,label])=>draft.details?.[key] ? <div key={key}><dt className="font-medium">{label}</dt><dd>{draft.details[key]}</dd></div>:null)}</dl>}</div>
    {draft?.mode==='owner'&&<div className="grid gap-2"><label htmlFor="publication-name" className="text-sm font-medium">Proposed display name</label><input id="publication-name" className="rounded border p-2" maxLength={120} value={name} disabled={!can('save')} onChange={event=>{setName(event.target.value);setConfirmed(false);}}/><div className="grid gap-3 sm:grid-cols-2">{PROFILE_DETAIL_FIELDS.map(([key,label])=><label className="grid gap-1 text-sm font-medium" key={key}>{label}<input className="rounded border p-2 font-normal" maxLength={160} value={details[key]??''} disabled={!can('save')} onChange={event=>{const value=event.target.value;setDetails(previous=>{const next={...previous};if(value)next[key]=value;else delete next[key];return next;});setConfirmed(false);}}/></label>)}</div><button type="button" disabled={!can('save')||name.trim()!==name||name.length<2||!validateProfileDetails(details)} onClick={()=>void submit('save')} className="rounded bg-slate-900 px-4 py-2 text-white disabled:opacity-50">Save new revision</button></div>}
    {draft?.fields && reconciled && <SeekerProfilePreview fields={draft.fields} details={draft.details ?? {}} />}
    {(actions.includes('consent')||actions.includes('approve'))&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={busy||(draft?.mode==='owner'&&dirty)} onChange={event=>setConfirmed(event.target.checked)}/>{draft?.mode==='owner'?'I consent to all saved profile fields being prepared for publication.':'I independently reviewed all fields and supporting claims in the exact saved revision. This is preparation approval, not public release.'}</label>}
    <div className="flex flex-wrap gap-2">
      {actions.includes('consent')&&<button type="button" disabled={!can('consent')||!confirmed||dirty} onClick={()=>void submit('consent')} className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50">Record consent</button>}
      {actions.includes('approve')&&<button type="button" disabled={!can('approve')||!confirmed} onClick={()=>void submit('approve')} className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50">Approve saved revision</button>}
      {actions.includes('withdraw')&&<button type="button" disabled={!can('withdraw')} onClick={()=>void submit('withdraw')} className="rounded border px-4 py-2 disabled:opacity-50">Withdraw consent / draft</button>}
      <button type="button" disabled={busy} onClick={()=>void refresh()} className="rounded border px-4 py-2 disabled:opacity-50">Refresh saved state</button>
    </div>
    <p role="status" className="text-sm text-slate-700">{status}</p>
    <p className="text-sm text-slate-600">Publication locked. Changes require fresh consent and independent review. Only enter information intended for public display. Registration references are proposed claims, not verified badges. Do not enter patient information, private addresses, documents or contact details.</p>
  </section>;
}
