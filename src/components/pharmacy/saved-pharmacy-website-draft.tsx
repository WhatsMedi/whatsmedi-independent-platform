'use client';
import { useMemo, useState } from 'react';
import { draftReadiness, filterSavedStock, type SavedDisclosureReceipt } from '@/whatsmedi/pharmacy-network/saved-disclosure-view';

const pageSize=25;
export function SavedPharmacyWebsiteDraft({ receipt }: { receipt: SavedDisclosureReceipt }) {
  const [query,setQuery]=useState('');
  const [availability,setAvailability]=useState<'all'|'in_stock'|'out_of_stock'>('all');
  const [page,setPage]=useState(0);
  const rows=useMemo(()=>filterSavedStock(receipt.stock,query,availability),[receipt.stock,query,availability]);
  const pageCount=Math.max(1,Math.ceil(rows.length/pageSize));
  const displayed=rows.slice(page*pageSize,(page+1)*pageSize);
  const readiness=draftReadiness(receipt,new Date());
  const date=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'}).format(new Date(receipt.observedAt));
  return <section aria-label="Saved pharmacy website draft" className="space-y-5 rounded-2xl border border-[#d6e2f4] bg-white p-4">
    <header className="border-b border-[#d6e2f4] pb-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-[#1259ba]">WhatsMedi Pharmacy Network™ · Private website preview</p>
      <h3 className="mt-2 text-xl font-semibold text-[#112290]">{receipt.disclosure.legalName}</h3>
      <p className="mt-1 text-sm">{receipt.disclosure.premisesAddress}, {receipt.disclosure.district}, Uttar Pradesh {receipt.disclosure.pinCode}</p>
      <p className="mt-2 text-xs text-slate-600">Saved draft version {receipt.version} · Fictional data only · Not published</p>
    </header>
    <div className="grid gap-3 sm:grid-cols-2">
      {[
        ['Pharmacy identity & premises','Draft saved — not verified'],
        ['Drug licence and holder','Verification pending'],
        ['Registered pharmacist','Verification pending'],
        ['Pharmacist photograph','Publication authorization pending'],
        ['Medicine stock',readiness.stock==='draft_saved'?'Recent draft saved — review pending':'Stock update or review required'],
        ['Official UP circulars','Original signed text verification pending'],
        ['Individual website','Not published'],
        ['Counter URL and QR','Not issued'],
      ].map(([label,status])=><article key={label} className="rounded-lg border border-[#d6e2f4] bg-[#eef5ff] p-3"><h4 className="text-sm font-semibold text-[#112290]">{label}</h4><p className="mt-1 text-xs">{status}</p></article>)}
    </div>
    <div>
      <h4 className="text-lg font-semibold text-[#112290]">Saved stock disclosure / स्टॉक विवरण</h4>
      <p className="mt-1 text-xs text-slate-600">Observation: {date} IST. Reported availability is not live inventory.</p>
      <div className="my-3 grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">Search saved medicines<input value={query} maxLength={200} onChange={e=>{setQuery(e.target.value);setPage(0);}} className="rounded-lg border p-2" /></label>
        <label className="grid gap-1 text-sm">Reported status<select value={availability} onChange={e=>{const v=e.target.value;if(v==='all'||v==='in_stock'||v==='out_of_stock'){setAvailability(v);setPage(0);}}} className="rounded-lg border p-2"><option value="all">All</option><option value="in_stock">In stock</option><option value="out_of_stock">Out of stock</option></select></label>
      </div>
      <p role="status" className="text-sm">{rows.length} of {receipt.stock.length} saved rows</p>
      <div className="overflow-x-auto"><table className="mt-2 w-full text-left text-sm"><thead><tr className="bg-[#eef5ff]"><th scope="col" className="p-2">Medicine</th><th scope="col" className="p-2">Reported availability</th></tr></thead><tbody>{displayed.map((row,index)=><tr key={page*pageSize+index} className="border-b"><td className="p-2 break-words">{row.medicine}</td><td className="p-2">{row.availability==='in_stock'?'In stock / उपलब्ध':'Out of stock / अनुपलब्ध'}</td></tr>)}</tbody></table></div>
      {rows.length===0&&<p className="mt-2 text-sm">No matching saved rows.</p>}
      <nav aria-label="Stock pages" className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" disabled={page===0} onClick={()=>setPage(v=>v-1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Previous</button>
        <span className="text-sm">Page {page+1} of {pageCount}</span>
        <button type="button" disabled={page+1>=pageCount} onClick={()=>setPage(v=>v+1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Next</button>
      </nav>
    </div>
    <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">Private draft only. Public website publication, public QR generation and compliance certification are not authorized. No medicine sales, prescriptions, payments or delivery.</p>
  </section>;
}
