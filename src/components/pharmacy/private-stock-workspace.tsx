'use client';
import { useRef, useState, type FormEvent } from 'react';
import { parsePharmacyDraft, type PharmacyDraft } from '@/whatsmedi/pharmacy-network/registry-draft';

type Row={medicine:string;availability:'in_stock'|'out_of_stock'};
type Receipt={id:string;version:number;disclosure:PharmacyDraft;stock:Row[];observedAt:string;publicationAuthorized:false};
type Command={profile:PharmacyDraft;csv:string;observedAt:string;commandKey:string;expectedVersion:number};
const blank:PharmacyDraft={legalName:'',category:'retail',premisesAddress:'',district:'',pinCode:'',jurisdiction:'IN-UP'};
const endpoint='/api/pharmacy/private-disclosures';
function readReceipt(value:unknown):Receipt{
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid response');
  const r=value as Record<string,unknown>;
  if(typeof r.id!=='string'||typeof r.version!=='number'||!Number.isSafeInteger(r.version)||r.version<1||r.publicationAuthorized!==false||typeof r.observedAt!=='string'||!Number.isFinite(Date.parse(r.observedAt))||!Array.isArray(r.stock)||r.stock.length>10000)throw Error('Invalid response');
  const disclosure=parsePharmacyDraft(r.disclosure);
  if(disclosure.category!=='retail'||!r.stock.every(row=>row&&typeof row.medicine==='string'&&['in_stock','out_of_stock'].includes(row.availability)))throw Error('Invalid response');
  return {id:r.id,version:r.version,disclosure,stock:r.stock,observedAt:r.observedAt,publicationAuthorized:false};
}
function message(status:number){
  if(status===401||status===403)return 'Access denied. Sign in as the authorised owner with multi-factor authentication.';
  if(status===409)return 'This version conflicts with a saved draft. Reload before editing.';
  if(status===400||status===413||status===415)return 'The stock or profile was rejected. Check the file format, fields and observation time.';
  return 'Private storage is unavailable. No save has been confirmed.';
}
export function PrivateStockWorkspace(){
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [receipt,setReceipt]=useState<Receipt|null>(null);
  const [profile,setProfile]=useState(blank);
  const [csv,setCsv]=useState('');
  const [fileName,setFileName]=useState('');
  const [observed,setObserved]=useState('');
  const [confirmed,setConfirmed]=useState(false);
  const [status,setStatus]=useState('Connect to the private preview to load a saved draft.');
  const [uncertain,setUncertain]=useState(false);
  const lock=useRef(false);
  const pending=useRef<Command|null>(null);
  const fileEpoch=useRef(0);
  const [fileKey,setFileKey]=useState(0);
  const clearUpload=()=>{fileEpoch.current++;setFileKey(k=>k+1);setCsv('');setFileName('');setObserved('');setConfirmed(false);};
  function resetAccess(){setReady(false);setReceipt(null);setProfile(blank);clearUpload();pending.current=null;setUncertain(false);}
  async function load(){
    if(lock.current)return;
    lock.current=true;setBusy(true);setStatus('Loading private draft…');
    try{
      const response=await fetch(endpoint,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000)});
      if(!response.ok){if(response.status===401||response.status===403||response.status===503)resetAccess();setStatus(message(response.status));return;}
      const body=await response.json();
      if(body.publicationAuthorized!==false||!Object.hasOwn(body,'draft'))throw Error('Invalid response');
      const saved=body.draft===null?null:readReceipt(body.draft);
      setReceipt(saved);setProfile(saved?.disclosure??blank);clearUpload();pending.current=null;setUncertain(false);setReady(true);
      setStatus(saved?'Saved draft loaded from the backend.':'No saved private draft exists. You may prepare a fictional retail pharmacy draft.');
    }catch{resetAccess();setStatus('Could not load private storage. No draft status is confirmed.');}
    finally{lock.current=false;setBusy(false);}
  }
  async function chooseFile(file:File|undefined){
    const epoch=++fileEpoch.current;
    setCsv('');setFileName('');setConfirmed(false);
    if(!file)return;
    if(file.size>900000||!file.name.toLowerCase().endsWith('.csv')){setStatus('Choose a CSV file under 900 KB.');return;}
    try{
      const value=await file.text();
      if(epoch!==fileEpoch.current)return;
      setCsv(value);setFileName(file.name);setStatus('File loaded locally; not saved.');
    }catch{if(epoch===fileEpoch.current)setStatus('Could not read the file.');}
  }
  async function save(event?:FormEvent<HTMLFormElement>){
    event?.preventDefault();
    if(lock.current||!ready||(!pending.current&&(!csv||!confirmed)))return;
    lock.current=true;setBusy(true);
    try{
      if(!pending.current){
        const clean=parsePharmacyDraft(profile);
        if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(observed))throw Error('Enter the stock observation date and time in IST.');
        const time=new Date(observed+':00+05:30');
        if(!Number.isFinite(time.getTime())||time.getTime()>Date.now())throw Error('Observation time must not be in the future.');
        pending.current={profile:clean,csv,observedAt:time.toISOString(),commandKey:crypto.randomUUID(),expectedVersion:receipt?.version??0};
      }
      const command=pending.current;
      setStatus('Saving private draft…');
      let response:Response;
      try{response=await fetch(endpoint,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(command),signal:AbortSignal.timeout(20000)});}
      catch{setUncertain(true);setStatus('Save outcome unknown. Retry the same submission or reload.');return;}
      if(!response.ok){
        if(response.status===401||response.status===403){resetAccess();}
        else if(response.status===409){pending.current=null;setUncertain(false);setReady(false);setReceipt(null);clearUpload();}
        else if(response.status>=500){setUncertain(true);}
        else{pending.current=null;setUncertain(false);}
        setStatus(message(response.status));return;
      }
      try{
        const body=await response.json();
        if(body.publicationAuthorized!==false)throw Error('Invalid response');
        const saved=readReceipt(body.draft);
        if(saved.version!==command.expectedVersion+1)throw Error('Unexpected version');
        setReceipt(saved);setProfile(saved.disclosure);clearUpload();pending.current=null;setUncertain(false);
        setStatus('Private draft saved. Reload to verify the persisted version.');
      }catch{setUncertain(true);setStatus('Save receipt could not be verified. Retry the same submission or reload.');}
    }catch(error){setStatus(error instanceof Error?error.message:'Invalid draft');}
    finally{lock.current=false;setBusy(false);}
  }
  const field=(key:'legalName'|'premisesAddress'|'district'|'pinCode',label:string,max:number)=><label className="grid gap-1 text-sm font-medium">{label}<input required maxLength={max} value={profile[key]} onChange={e=>setProfile(v=>({...v,[key]:e.target.value}))} className="rounded-lg border p-2" /></label>;
  return <section className="space-y-4 rounded-xl border p-4" aria-label="Private stock and disclosure workspace">
    <h3 className="font-semibold">Stock and disclosure drafts</h3>
    <p className="text-sm text-amber-900">Controlled synthetic preview. Use fictional pharmacy and medicine data only. No patient records, real licences or public publication.</p>
    <button type="button" disabled={busy} onClick={()=>void load()} className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50">{ready?'Reload saved draft':'Connect private workspace'}</button>
    <p role="status" aria-live="polite" className="text-sm">{status}</p>
    {receipt&&ready&&<div className="space-y-2 rounded-lg bg-slate-50 p-3 text-sm"><p>Saved version: <b>{receipt.version}</b> · {receipt.stock.length} rows</p><p>Observation (UTC): {receipt.observedAt}</p><p>Private draft — publication disabled.</p><ul className="max-h-48 overflow-auto">{receipt.stock.slice(0,20).map((row,i)=><li key={i}>{row.medicine} — {row.availability.replaceAll('_',' ')}</li>)}</ul>{receipt.stock.length>20&&<p>Showing first 20 rows.</p>}</div>}
    {ready&&<form onSubmit={save} className="space-y-3"><fieldset disabled={busy||uncertain} className="grid gap-3 disabled:opacity-70">
      {field('legalName','Fictional pharmacy name',200)}{field('premisesAddress','Fictional licensed premises',500)}{field('district','UP district',100)}{field('pinCode','PIN code',6)}
      <p className="text-xs">Retail pharmacy only. Hospital price-ledger support is pending.</p>
      <label className="grid gap-1 text-sm font-medium">Stock CSV<input key={fileKey} type="file" accept=".csv,text/csv" onChange={e=>void chooseFile(e.target.files?.[0])}/></label>
      {fileName&&<p className="text-xs">Selected: {fileName}</p>}
      <p className="text-xs text-slate-600">Use Brand,Quantity columns. Do not include invoices or customer information.</p>
      <label className="grid gap-1 text-sm font-medium">Stock observation date and time (IST)<input type="datetime-local" required value={observed} onChange={e=>setObserved(e.target.value)} className="rounded-lg border p-2"/></label>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I confirm that all entries are fictional and this is a private stock observation.</label>
      <button type="submit" disabled={busy||!confirmed||!csv} className="rounded-lg bg-teal-800 px-4 py-2 text-white disabled:opacity-50">Save private draft</button>
    </fieldset>{uncertain&&<button type="button" disabled={busy} onClick={()=>void save()} className="rounded-lg border px-4 py-2 text-sm">Retry same submission</button>}</form>}
  </section>;
}
