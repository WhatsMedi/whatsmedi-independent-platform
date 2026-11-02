'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'

const primaryActions = [
  ['Ask MedCareGPT', '/whatsmedi-ai'],
  ['Understand Reports', '/seekers/understand-medical-report'],
  ['Symptoms', '/seekers/understand-symptom'],
  ['Find Care', '/seekers/find-care'],
] as const

const inlineMoreAction = ['Explore Health Topics', '/explore'] as const

export function MedCareGPTActions() {
  const [expanded, setExpanded] = useState(false)
  const moreButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!expanded) return
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setExpanded(false)
        window.requestAnimationFrame(() => moreButtonRef.current?.focus())
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [expanded])

  return <div className="mt-6 flex flex-wrap justify-center gap-2" aria-label="MedCareGPT starting points">
    {primaryActions.map(([label, href]) => <Link key={label} href={href} className="rounded-full border border-slate-200/90 bg-white/80 px-4 py-2 text-sm text-slate-600 transition-colors hover:border-teal-600/60 hover:bg-teal-50/40 hover:text-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-600/30">{label}</Link>)}
    {!expanded && <button ref={moreButtonRef} type="button" aria-expanded={false} aria-controls="medcaregpt-more-action" onClick={() => setExpanded(true)} className="rounded-full border border-slate-200/90 bg-white/80 px-4 py-2 text-sm text-slate-600 transition-colors hover:border-teal-600/60 hover:bg-teal-50/40 hover:text-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-600/30">More</button>}
    {expanded && <Link id="medcaregpt-more-action" href={inlineMoreAction[1]} aria-label={`More action: ${inlineMoreAction[0]}`} className="rounded-full border border-teal-200 bg-teal-50/70 px-4 py-2 text-sm text-teal-800 transition-colors hover:border-teal-600/60 hover:bg-teal-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30">{inlineMoreAction[0]}</Link>}
  </div>
}
