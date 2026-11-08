'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useId, useState } from 'react'
import { WHATSMEDI_BRAND_ASSETS } from '@/whatsmedi/website/brand-assets'

const navigation = [
  ['Products', '#products'],
  ['For Seekers', '#audiences'],
  ['For Providers', '#audiences'],
  ['Solutions', '#how-it-works'],
  ['About', '#trust'],
]

export function HomepageSidebar() {
  const [open, setOpen] = useState(false)
  const panelId = useId()

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [])

  return <>
    <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(true)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-800 transition hover:border-teal-600 hover:text-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2">Menu</button>
    {open && <>
      <button type="button" aria-label="Close navigation" onClick={() => setOpen(false)} className="fixed inset-0 z-30 bg-slate-950/20" />
      <aside id={panelId} aria-label="WhatsMedi navigation" className="fixed inset-y-0 left-0 z-40 flex w-[min(20rem,86vw)] flex-col border-r border-slate-200 bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <Link href="/" onClick={() => setOpen(false)} aria-label="WhatsMedi home"><Image src={WHATSMEDI_BRAND_ASSETS.websiteLight} alt="WhatsMedi — Healthcare on WhatsApp" width={1600} height={400} className="h-10 w-auto object-contain" /></Link>
          <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600">Close</button>
        </div>
        <Link href="/whatsmedi-ai" onClick={() => setOpen(false)} className="mt-8 rounded-xl bg-slate-950 px-4 py-3 text-center text-sm font-semibold text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2">+ New chat</Link>
        <nav className="mt-8 grid gap-1" aria-label="Sidebar navigation">
          {navigation.map(([label, href]) => <Link key={label} href={href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-3 text-sm font-medium text-slate-700 transition hover:bg-teal-50 hover:text-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-600">{label}</Link>)}
        </nav>
        <div className="mt-auto border-t border-slate-200 pt-5 text-sm">
          <Link href="/login" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600">Log in</Link>
          <Link href="/signup" onClick={() => setOpen(false)} className="mt-2 block rounded-lg bg-teal-600 px-3 py-2 text-center font-semibold text-white hover:bg-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2">Join Early Access</Link>
        </div>
      </aside>
    </>}
  </>
}
