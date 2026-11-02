'use client'

import { ChangeEvent, FormEvent, KeyboardEvent, MouseEvent, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Mic, MicOff } from 'lucide-react'
import { buildWhatsAppHandoff } from '@/whatsmedi/messaging/whatsapp-handoff'
import { FoundingProviderOffer } from '@/whatsmedi/website/founding-provider-offer'

type SpeechRecognitionResultEvent = Event & {
  results: { [index: number]: { [index: number]: { transcript: string }; isFinal: boolean }; length: number }
}
type SpeechRecognitionLike = {
  continuous: boolean
  interimResults: boolean
  lang: string
  onstart: (() => void) | null
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null
  onerror: ((event: Event & { error?: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike
type SpeechRecognitionWindow = Window & { SpeechRecognition?: SpeechRecognitionConstructor; webkitSpeechRecognition?: SpeechRecognitionConstructor }

const primaryActions = [
  ['Ask WhatsMedi', '/whatsmedi-ai'],
  ['Understand Reports', '/seekers/understand-medical-report'],
  ['For Providers', '/providers'],
  ['MedCareGPT', '/products/medcaregpt'],
] as const

const additionalActions = [
  ['Explore Health Topics', '/explore'],
  ['Healthcare AI', '/products/healthcare-ai-platform'],
  ['Pharmacy Network', '/providers/pharmacies'],
  ['BeatNCD™', 'https://wa.me/917060112112?text=Start%20BeatNCD'],
] as const

const platformPathway = [
  {
    label: 'Structure',
    title: 'One governed platform',
    description: 'Seeker, provider, MedCareGPT and WhatsApp entry points share the same identity, consent and role boundaries.',
  },
  {
    label: 'Process',
    title: 'A clear next step',
    description: 'Start with a question, choose WhatsApp or secure web, confirm what you share, then continue only through an authorised workflow.',
  },
  {
    label: 'Outcome',
    title: 'Traceable progress',
    description: 'Supported actions remain visible as drafts or pending states until the required verification, provider review and consent checks are complete.',
  },
] as const

export function HomepageActions() {
  const [expanded, setExpanded] = useState(false)
  const actionsRef = useRef<HTMLDivElement>(null)
  const moreButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!expanded) return
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setExpanded(false)
        moreButtonRef.current?.focus()
      }
    }
    const closeOnOutsidePointer = (event: globalThis.PointerEvent) => {
      if (!actionsRef.current?.contains(event.target as Node)) setExpanded(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    document.addEventListener('pointerdown', closeOnOutsidePointer)
    const firstAction = actionsRef.current?.querySelector<HTMLAnchorElement>('[data-homepage-more-action]')
    firstAction?.focus()
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
    }
  }, [expanded])

  const closeAfterNavigation = () => setExpanded(false)

  return <div ref={actionsRef} className="mt-5 flex flex-wrap justify-center gap-2" aria-label="WhatsMedi starting points">
    {primaryActions.map(([label, href]) => <Link key={label} href={href} className="rounded-full border border-slate-200/90 bg-white/80 px-4 py-2 text-sm text-slate-600 transition-colors hover:border-teal-600/60 hover:bg-teal-50/40 hover:text-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-600/30">{label}</Link>)}
    <button ref={moreButtonRef} type="button" aria-expanded={expanded} aria-controls="homepage-more-actions" onClick={() => setExpanded((open) => !open)} className="rounded-full border border-slate-200/90 bg-white/80 px-4 py-2 text-sm text-slate-600 transition-colors hover:border-teal-600/60 hover:bg-teal-50/40 hover:text-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-600/30">{expanded ? 'Less' : 'More'}</button>
    {expanded && <div id="homepage-more-actions" role="region" aria-label="More WhatsMedi starting points" className="basis-full mt-2 w-full rounded-2xl border border-slate-200/90 bg-white/80 p-3 text-left sm:p-4">
      <div className="grid gap-2 sm:grid-cols-2">
        {additionalActions.map(([label, href]) => <Link key={label} data-homepage-more-action href={href} onClick={closeAfterNavigation} className="rounded-xl border border-slate-200/80 bg-white px-3 py-3 text-sm text-slate-700 transition-colors hover:border-teal-600/60 hover:bg-teal-50 hover:text-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-600/30">{label}</Link>)}
      </div>
    </div>}
    <div className="basis-full pt-3 text-left"><FoundingProviderOffer compact /></div>
    <section aria-labelledby="homepage-pathway-heading" className="basis-full pt-4 text-left">
      <div className="rounded-2xl border border-slate-200/90 bg-white/75 p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-700">How WhatsMedi works</p>
            <h2 id="homepage-pathway-heading" className="mt-1 text-lg font-semibold text-slate-950">Structure → process → outcome</h2>
          </div>
          <span className="text-xs text-slate-500">Every step follows its function.</span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {platformPathway.map((step) => <article key={step.label} className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">{step.label}</p>
            <h3 className="mt-1 text-sm font-semibold text-slate-900">{step.title}</h3>
            <p className="mt-1 text-xs leading-5 text-slate-600">{step.description}</p>
          </article>)}
        </div>
      </div>
    </section>
  </div>
}

export function HomepageComposer() {
  const promptExamples = [
    'Ask about a health concern',
    'Help me understand a medical report',
    'Find care options near me',
    'Explore healthier habits',
  ]
  const form = useRef<HTMLFormElement>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const attachmentInput = useRef<HTMLInputElement>(null)
  const submitting = useRef(false)
  const [draft, setDraft] = useState('')
  const [promptExampleIndex, setPromptExampleIndex] = useState(0)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [dictationDetailsOpen, setDictationDetailsOpen] = useState(false)
  const [attachmentDetailsOpen, setAttachmentDetailsOpen] = useState(false)
  const [selectedAttachment, setSelectedAttachment] = useState<{ name: string; size: number; type: string } | null>(null)
  const [dictationState, setDictationState] = useState<'idle' | 'consent' | 'requesting' | 'listening' | 'stopped' | 'unsupported' | 'denied' | 'error'>('idle')
  const recognition = useRef<SpeechRecognitionLike | null>(null)
  const dictationTranscript = useRef('')
  const dictationBase = useRef('')

  useEffect(() => {
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDictationDetailsOpen(false)
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [])

  useEffect(() => () => {
    recognition.current?.abort()
    recognition.current = null
  }, [])

  useEffect(() => {
    if (draft) return
    const timer = window.setInterval(() => {
      setPromptExampleIndex((index) => (index + 1) % promptExamples.length)
    }, 4200)
    return () => window.clearInterval(timer)
  }, [draft, promptExamples.length])

  const handleWorkspaceHandoff = (event: FormEvent<HTMLFormElement>) => {
    if (!draft.trim()) {
      event.preventDefault()
      setFeedback('Enter a question before continuing to the workspace.')
      textarea.current?.focus()
      return
    }
    if (submitting.current) { event.preventDefault(); return }
    submitting.current = true
    setIsSubmitting(true)
  }

  const handleWhatsAppContinue = (event: MouseEvent<HTMLAnchorElement>) => {
    const prompt = draft.trim()
    if (!prompt) return
    const approved = window.confirm('Continue to WhatsApp with this text? You will review and send it yourself. WhatsMedi does not send messages automatically.')
    if (!approved) {
      event.preventDefault()
      textarea.current?.focus()
    }
  }

  const whatsappDestination = draft.trim()
    ? buildWhatsAppHandoff('general', draft)
    : buildWhatsAppHandoff('general')

  const onChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setDraft(event.currentTarget.value)
    if (event.currentTarget.value.trim()) setFeedback('')
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
      event.preventDefault()
      form.current?.requestSubmit()
    }
  }

  const getSpeechRecognition = () => {
    const speechWindow = window as SpeechRecognitionWindow
    return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null
  }

  const startDictation = async () => {
    const SpeechRecognition = getSpeechRecognition()
    if (!SpeechRecognition) {
      setDictationState('unsupported')
      setDictationDetailsOpen(true)
      return
    }
    if (!window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      setDictationState('error')
      setDictationDetailsOpen(true)
      return
    }
    setDictationState('requesting')
    try {
      // Request permission explicitly, then release the stream immediately. SpeechRecognition
      // owns recognition; WhatsMedi never records or uploads the captured audio.
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('microphone-api-unavailable')
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach((track) => track.stop())

      const instance = new SpeechRecognition()
      recognition.current = instance
      dictationTranscript.current = ''
      dictationBase.current = draft.trim()
      instance.continuous = false
      instance.interimResults = true
      instance.lang = 'en-IN'
      instance.onstart = () => setDictationState('listening')
      instance.onresult = (event) => {
        let finalText = ''
        let interimText = ''
        for (let index = 0; index < event.results.length; index += 1) {
          const result = event.results[index]
          if (result.isFinal) finalText += result[0].transcript
          else interimText += result[0].transcript
        }
        const nextText = `${finalText}${interimText}`.trim()
        if (nextText) {
          dictationTranscript.current = nextText
          setDraft(dictationBase.current ? `${dictationBase.current} ${nextText}` : nextText)
        }
      }
      instance.onerror = (event) => {
        const error = event.error
        setDictationState(error === 'not-allowed' || error === 'service-not-allowed' ? 'denied' : 'error')
        setDictationDetailsOpen(true)
        recognition.current = null
      }
      instance.onend = () => {
        setDictationState((current) => current === 'listening' ? 'stopped' : current)
        recognition.current = null
        textarea.current?.focus()
      }
      instance.start()
    } catch (error) {
      setDictationState(error instanceof DOMException && error.name === 'NotAllowedError' ? 'denied' : 'error')
      setDictationDetailsOpen(true)
      recognition.current = null
    }
  }

  const handleDictationClick = () => {
    if (recognition.current && dictationState === 'listening') {
      recognition.current.stop()
      return
    }
    const SpeechRecognition = getSpeechRecognition()
    if (!SpeechRecognition) {
      setDictationState('unsupported')
      setDictationDetailsOpen(true)
      return
    }
    if (dictationState === 'consent' || dictationState === 'requesting') return
    setDictationState('consent')
    setDictationDetailsOpen(true)
  }

  return <div className="mx-auto mt-4 w-full max-w-[770px] sm:mt-5">
    <form ref={form} action="/whatsmedi-ai" method="get" onSubmit={handleWorkspaceHandoff} className="flex min-h-[88px] w-full items-center gap-2 rounded-[2rem] border border-slate-200/90 bg-white px-4 py-3 text-left shadow-[0_12px_42px_rgba(15,23,42,.075)] transition-shadow focus-within:border-teal-600/70 focus-within:shadow-[0_16px_48px_rgba(15,23,42,.11)] focus-within:ring-2 focus-within:ring-teal-600/15 max-[359px]:gap-1.5 max-[359px]:px-3 sm:min-h-[106px] sm:gap-4 sm:px-5 sm:py-4">
      <button type="button" aria-haspopup="menu" aria-expanded={attachmentDetailsOpen} aria-controls="workspace-tools" aria-label="Open healthcare tools" title="Healthcare tools" onClick={() => setAttachmentDetailsOpen((open) => !open)} className="grid size-10 shrink-0 place-items-center rounded-full border border-slate-100 bg-slate-50 text-3xl font-light leading-none text-slate-800 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600 max-[359px]:size-9 max-[359px]:text-2xl sm:size-12 sm:text-4xl">+</button>
      <input ref={attachmentInput} type="file" accept="image/*,.pdf,.doc,.docx,.txt" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) setSelectedAttachment({ name: file.name, size: file.size, type: file.type }); setAttachmentDetailsOpen(true) }} />
      <label htmlFor="homepage-workspace-prompt" className="sr-only">Describe what you would like to explore in the private workspace</label>
      <textarea ref={textarea} id="homepage-workspace-prompt" name="prompt" rows={1} value={draft} aria-invalid={feedback ? 'true' : 'false'} aria-describedby={feedback ? 'homepage-workspace-feedback' : undefined} onChange={onChange} onKeyDown={onKeyDown} className="block min-h-8 min-w-0 flex-1 resize-none border-0 bg-transparent px-0 py-1 text-base leading-6 text-slate-900 outline-none placeholder:text-slate-400 focus:ring-0 max-[359px]:text-sm sm:text-xl" placeholder={promptExamples[promptExampleIndex]} />
      <button type="button" aria-pressed={dictationState === 'listening'} aria-expanded={dictationDetailsOpen} aria-controls="dictation-details" aria-label={dictationState === 'listening' ? 'Stop dictation' : 'Start microphone dictation'} title={dictationState === 'listening' ? 'Stop dictation' : 'Start dictation'} onClick={handleDictationClick} className={`grid size-10 shrink-0 place-items-center rounded-full border border-slate-100 ${dictationState === 'listening' ? 'bg-teal-50 text-teal-700 ring-2 ring-teal-600' : 'bg-slate-50 text-slate-500'} hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600 max-[359px]:size-9 sm:size-12`}>{dictationState === 'unsupported' || dictationState === 'denied' ? <MicOff aria-hidden="true" size={21} /> : <Mic aria-hidden="true" size={21} />}</button>
      <a href={whatsappDestination} target="_blank" rel="noreferrer" onClick={handleWhatsAppContinue} aria-label="Connect with WhatsMedi on WhatsApp" title="Connect with WhatsMedi on WhatsApp" className="grid size-11 shrink-0 place-items-center rounded-full bg-[#25D366] transition hover:bg-[#1da851] focus:outline-none focus:ring-2 focus:ring-[#25D366] focus:ring-offset-2 max-[359px]:size-10 sm:size-14"><Image src="/brand/whatsapp-symbol-white.svg" alt="" width={22} height={22} aria-hidden="true" />{isSubmitting && <span className="sr-only">Continuing to workspace</span>}</a>
    </form>
    <p className="sr-only">Continue on Web submits this question to the authorized workspace. Continue on WhatsApp opens the WhatsMedi universal line +91 70601 12112 with your question prefilled; WhatsMedi does not send it automatically.</p>
    <p id="homepage-workspace-feedback" role="status" aria-live="assertive" aria-atomic="true" className={feedback ? 'mt-2 text-left text-sm text-rose-700' : 'sr-only'}>{feedback}</p>
    {dictationDetailsOpen && <div id="dictation-details" role="status" className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-left text-xs leading-5 text-slate-600">
      {dictationState === 'consent' && <><p>Microphone dictation uses your browser&apos;s speech-recognition service. Audio may be processed by your browser vendor; WhatsMedi does not record or upload it.</p><div className="mt-2 flex flex-wrap gap-2"><button type="button" onClick={startDictation} className="rounded-lg bg-slate-900 px-3 py-2 font-semibold text-white">Allow microphone dictation</button><button type="button" onClick={() => { setDictationState('idle'); setDictationDetailsOpen(false) }} className="rounded-lg border border-slate-300 px-3 py-2">Not now</button></div></>}
      {dictationState === 'requesting' && <p>Requesting microphone permission…</p>}
      {dictationState === 'listening' && <p>Listening… speak clearly. Click the microphone again to stop. Your text will remain editable and will not be submitted automatically.</p>}
      {dictationState === 'stopped' && <p>Dictation stopped. Review or correct the text before submitting.</p>}
      {dictationState === 'unsupported' && <p>Dictation is unavailable in this browser. Try a current Chrome or Edge browser with microphone access.</p>}
      {dictationState === 'denied' && <p>Microphone permission was denied. Allow microphone access in your browser settings, then try again.</p>}
      {dictationState === 'error' && <p>Dictation could not start. No audio was saved or uploaded. You can continue by typing your question.</p>}
      {dictationState === 'idle' && <p>Start dictation to add an editable transcript to your question. You review and submit it yourself.</p>}
    </div>}
    {selectedAttachment && <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-left text-xs text-teal-900"><span className="min-w-0 truncate">{selectedAttachment.name} <span className="text-teal-700">· selected locally, not uploaded</span></span><button type="button" className="shrink-0 font-semibold underline underline-offset-2" onClick={() => { setSelectedAttachment(null); if (attachmentInput.current) attachmentInput.current.value = '' }}>Remove</button></div>}
    {attachmentDetailsOpen && <div id="workspace-tools" role="menu" aria-label="Healthcare tools" className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-left text-xs leading-5 text-slate-600"><p className="font-semibold text-slate-900">Choose a supported starting point</p><div className="mt-2 grid gap-1 sm:grid-cols-2"><Link role="menuitem" href="/seekers/understand-medical-report" className="rounded-lg px-3 py-2 font-medium hover:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600">Understand a report</Link><Link role="menuitem" href="/seekers/understand-symptom" className="rounded-lg px-3 py-2 font-medium hover:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600">Understand a symptom</Link><Link role="menuitem" href="/seekers/find-care" className="rounded-lg px-3 py-2 font-medium hover:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600">Find care</Link><Link role="menuitem" href="/seekers/family-health" className="rounded-lg px-3 py-2 font-medium hover:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600">Family health</Link><Link role="menuitem" href="/seekers/follow-up" className="rounded-lg px-3 py-2 font-medium hover:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600">Follow up</Link><Link role="menuitem" href="/providers" className="rounded-lg px-3 py-2 font-medium hover:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600">Provider handoff</Link></div><p className="mt-3">Secure document upload and analysis require an authenticated, consented workspace.</p><div className="mt-2 flex flex-wrap gap-2"><button type="button" className="rounded-lg bg-slate-900 px-3 py-2 font-semibold text-white" onClick={() => attachmentInput.current?.click()}>Choose file</button><Link href="/login?returnTo=%2Fwhatsmedi-ai" className="rounded-lg border border-slate-300 px-3 py-2 font-semibold text-slate-700">Continue to secure workspace</Link></div></div>}
  </div>
}
