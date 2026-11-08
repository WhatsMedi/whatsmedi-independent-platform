'use client'
import { useRef, useState, type FormEvent } from 'react'
export function NameForm({query}:{query:string}) {
  const [name,setName]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  const lock=useRef(false)
  async function save(event:FormEvent) {
    event.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setError('')
    try {
      const response=await fetch(`/api/auth/name?${query}`,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({name}),signal:AbortSignal.timeout(15000)})
      if(!response.ok)throw new Error()
      const value=await response.json();if(typeof value.destination!=='string'||!value.destination.startsWith('/')||value.destination.startsWith('//'))throw new Error()
      window.location.assign(value.destination)
    }catch{setError('Your name could not be saved. Please retry.')}finally{lock.current=false;setBusy(false)}
  }
  return <form onSubmit={save} className="mt-5 space-y-4"><label htmlFor="profile-name" className="block text-sm font-medium">Your name</label><input id="profile-name" name="name" autoComplete="name" value={name} onChange={event=>setName(event.target.value)} required maxLength={120} disabled={busy} className="min-h-12 w-full rounded-xl border border-slate-300 px-4 focus-visible:ring-2 focus-visible:ring-teal-700"/>{error&&<p role="alert" className="text-sm text-red-700">{error}</p>}<button disabled={busy||!name.trim()} className="min-h-12 w-full rounded-xl bg-slate-950 px-4 font-semibold text-white disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-teal-700">{busy?'Saving…':'Continue to WhatsMedi'}</button></form>
}
