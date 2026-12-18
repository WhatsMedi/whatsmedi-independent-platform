'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { availableEditorActions, parseEditorState, type EditorState, type PublicationAction } from '@/whatsmedi/provider-experience/publication-editor-model';

export function PublicationEditor({ providerId, organisationName }: {providerId:string;organisationName:string}) {
  const [draft,setDraft] = useState<EditorState|null>(null);
  const [name,setName] = useState(organisationName);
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
    setDraft(next);setName(next.fields?.displayName ?? organisationName);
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
        providerId,action,expectedRevision:draft.revision,...(action==='save'?{displayName:name}:{}),
      })});
      if(!response.ok) throw new Error('Command not confirmed.');
      await read();
      setStatus('Saved state reloaded from the server. Public listing remains disabled.');
    }catch{
      setStatus('Outcome not confirmed. Refresh the saved revision before submitting another command. Do not retry automatically.');
    }finally{running.current=false;setBusy(false);}
  }
  const actions=availableEditorActions(draft,reconciled);
  const can=(action:PublicationAction)=>!busy&&actions.includes(action);
  return <section className="space-y-4 rounded-2xl border bg-white p-6" aria-label="Private provider website editor">
    <div><p className="text-xs font-semibold text-blue-800">Development only · not published</p><h2 className="mt-1 text-xl font-semibold">Provider website editor</h2><p className="mt-2 text-sm text-slate-600">Prepare a minimal public identity for independent review. No website, QR or visiting card is issued by this editor.</p></div>
    <div className="rounded-xl bg-slate-50 p-4"><p className="text-sm">Saved revision: {draft?.revision ?? '—'} · {draft?.state.replaceAll('_',' ') ?? 'unavailable'}</p><p className="text-sm">Session mode: {draft?.mode ?? 'unavailable'}</p><h3 className="mt-3 text-lg font-semibold">{draft?.fields?.displayName ?? 'No saved profile'}</h3>{draft?.fields && <p className="text-sm">{draft.fields.providerType.toLowerCase()}</p>}</div>
    {draft?.mode==='owner'&&<div className="grid gap-2"><label htmlFor="publication-name" className="text-sm font-medium">Proposed display name</label><input id="publication-name" className="rounded border p-2" maxLength={120} value={name} disabled={!can('save')} onChange={event=>{setName(event.target.value);setConfirmed(false);}}/><button type="button" disabled={!can('save')||name.trim()!==name||name.length<2} onClick={()=>void submit('save')} className="rounded bg-slate-900 px-4 py-2 text-white disabled:opacity-50">Save new revision</button></div>}
    {(actions.includes('consent')||actions.includes('approve'))&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={busy||(draft?.mode==='owner'&&name!==draft.fields?.displayName)} onChange={event=>setConfirmed(event.target.checked)}/>{draft?.mode==='owner'?'I consent to the saved display name and provider category being prepared for publication.':'I independently reviewed the exact saved revision. This is preparation approval, not public release.'}</label>}
    <div className="flex flex-wrap gap-2">
      {actions.includes('consent')&&<button type="button" disabled={!can('consent')||!confirmed||name!==draft?.fields?.displayName} onClick={()=>void submit('consent')} className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50">Record consent</button>}
      {actions.includes('approve')&&<button type="button" disabled={!can('approve')||!confirmed} onClick={()=>void submit('approve')} className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50">Approve saved revision</button>}
      {actions.includes('withdraw')&&<button type="button" disabled={!can('withdraw')} onClick={()=>void submit('withdraw')} className="rounded border px-4 py-2 disabled:opacity-50">Withdraw consent / draft</button>}
      <button type="button" disabled={busy} onClick={()=>void refresh()} className="rounded border px-4 py-2 disabled:opacity-50">Refresh saved state</button>
    </div>
    <p role="status" className="text-sm text-slate-700">{status}</p>
    <p className="text-sm text-slate-600">Publication locked. Changes require fresh consent and independent review. Do not enter patient information, registration documents or private contact details.</p>
  </section>;
}
