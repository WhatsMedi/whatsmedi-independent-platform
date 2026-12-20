'use client';

import { WHATSMEDI_BRAND_ASSETS } from '@/whatsmedi/website/brand-assets';

import Image from 'next/image';
import Link from 'next/link';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { ArrowUp, CheckCircle2, ChevronRight, CircleHelp, Clock3, HeartPulse, Menu, MessageCircle, Plus, Search, ShieldCheck, Sparkles, Users, X } from 'lucide-react';
import { whatsMediHealthAssistantIdentity as identity } from '@/whatsmedi/health-ai/assistant-identity';
import { isConversation, SYNTHETIC_STARTERS, workspaceRequest, type WorkspaceConversation } from '@/whatsmedi/workspace-preview/ui-client';
import { PersonalRecordsPanel } from './personal-records';
import { ContinuityReadback } from '@/app/seekers/continuity-readback';

type View = 'Ask' | 'Today' | 'Next' | 'My Health' | 'My Care' | 'Family';
const areas = [
  { name: 'Ask' as const, icon: MessageCircle }, { name: 'Today' as const, icon: Clock3 },
  { name: 'Next' as const, icon: Sparkles }, { name: 'My Health' as const, icon: HeartPulse },
  { name: 'My Care' as const, icon: CheckCircle2 }, { name: 'Family' as const, icon: Users },
];
const planned: Partial<Record<View, { title: string; description: string; href: string; label: string }>> = {
  Family: { title: 'Care for your family, with permission.', description: 'Family invitations and delegated access are not active in this workspace. Each member needs their own verified identity and scoped sharing.', href: '/seekers/family-health', label: 'About family healthcare' },
};

export default function WhatsMediAiWorkspace() {
  const [view, setView] = useState<View>('Today');
  const [drawer, setDrawer] = useState(false);
  const [consent, setConsent] = useState(false);
  const [csrf, setCsrf] = useState('');
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [conversations, setConversations] = useState<WorkspaceConversation[]>([]);
  const [active, setActive] = useState<WorkspaceConversation | null>(null);
  const [entryNotice, setEntryNotice] = useState(false);
  const pending = useRef<{ message: string; conversation: string; key: string } | null>(null);
  const requestLock = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const messageEnd = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedView = params.get('view');
    if (areas.some(area => area.name === requestedView)) setView(requestedView as View);
    const prompt = params.get('prompt');
    if (prompt && SYNTHETIC_STARTERS.some(text => text === prompt)) { setView('Ask'); setDraft(prompt); }
    else if (prompt) setEntryNotice(true);
    return () => controller.current?.abort();
  }, []);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setDrawer(false); };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, []);
  useEffect(() => { messageEnd.current?.scrollIntoView({ block: 'nearest' }); }, [active?.messages.length]);

  async function perform(work: (signal: AbortSignal) => Promise<void>) {
    if (requestLock.current) return;
    requestLock.current = true; setBusy(true); setError('');
    const abort = new AbortController(); controller.current = abort;
    const timer = setTimeout(() => abort.abort(), 20000);
    try { await work(abort.signal); }
    catch (e) { setError(e instanceof Error && e.name !== 'AbortError' ? e.message : 'Connection interrupted. Your draft has been kept; try again when ready.'); }
    finally { clearTimeout(timer); requestLock.current = false; setBusy(false); }
  }
  async function connect() {
    if (!consent) return;
    await perform(async signal => {
      setConnected(false); setCsrf(''); setActive(null); setConversations([]);
      const session = await workspaceRequest({ action: 'session' }, undefined, signal);
      if (session.synthetic !== true || typeof session.csrf !== 'string' || !session.csrf) throw new Error('A valid private synthetic session could not be established.');
      const data = await workspaceRequest({ action: 'list' }, session.csrf, signal);
      if (!Array.isArray(data.conversations) || !data.conversations.every(isConversation)) throw new Error('Conversation history is unavailable. Please reconnect.');
      setCsrf(session.csrf); setConversations(data.conversations); setActive(data.conversations[0] ?? null); setConnected(true);
    });
  }
  async function newChat() {
    if (!connected || !csrf || !consent) return;
    await perform(async signal => {
      const data = await workspaceRequest({ action: 'new' }, csrf, signal);
      if (!isConversation(data.conversation)) throw new Error('The new conversation could not be verified. Reconnect before trying again.');
      setConversations(items => [data.conversation as WorkspaceConversation, ...items]); setActive(data.conversation); setView('Ask'); setDrawer(false); pending.current = null;
    });
  }
  async function send(event?: FormEvent) {
    event?.preventDefault();
    if (!active || !connected || !consent || !draft.trim()) return;
    if (!SYNTHETIC_STARTERS.some(text => text === draft)) { setError('This preview accepts only the two approved synthetic messages below. Do not enter personal health information.'); return; }
    const conversation = active.id, message = draft;
    if (!pending.current || pending.current.message !== message || pending.current.conversation !== conversation) pending.current = { message, conversation, key: crypto.randomUUID() };
    const key = pending.current.key;
    await perform(async signal => {
      const data = await workspaceRequest({ action: 'send', conversationId: conversation, message, consent: true, idempotencyKey: key }, csrf, signal);
      if (!isConversation(data.conversation) || data.conversation.id !== conversation) throw new Error('The conversation update could not be verified. Your draft has been kept.');
      setActive(data.conversation); setConversations(items => [data.conversation as WorkspaceConversation, ...items.filter(item => item.id !== conversation)]); setDraft(''); pending.current = null;
    });
  }
  async function copyMessage(id: string, content: string) {
    try { await navigator.clipboard.writeText(content); setCopiedId(id); }
    catch { setError('Copy is unavailable. Select the message text to copy it.'); }
  }
  const visible = conversations.filter(c => `${c.title} ${c.messages.map(m => m.content).join(' ')}`.toLowerCase().includes(query.toLowerCase()));
  const unavailable = planned[view];
  const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2';
  return <main className="min-h-dvh bg-[#fcfefd] text-slate-950">
    <a href="#workspace-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:p-3">Skip to workspace</a>
    <div className="flex min-h-dvh">
      {drawer && <button onClick={() => setDrawer(false)} aria-label="Close navigation overlay" className="fixed inset-0 z-20 bg-slate-950/30 lg:hidden" />}
      <aside id="workspace-navigation" aria-label="Workspace navigation" className={`${drawer ? 'fixed inset-y-0 left-0 z-30 flex' : 'hidden'} w-72 shrink-0 flex-col border-r border-slate-200 bg-[#f3f8f6] p-5 lg:sticky lg:top-0 lg:flex lg:h-dvh`}>
        <div className="flex items-center justify-between"><Link href="/" aria-label="WhatsMedi home" className={focusRing}><Image src={WHATSMEDI_BRAND_ASSETS.master} alt="WhatsMedi — Healthcare on WhatsApp" width={1380} height={893} className="h-auto w-44 object-contain" priority /></Link><button onClick={() => setDrawer(false)} aria-label="Close navigation" className={`rounded-lg p-2 lg:hidden ${focusRing}`}><X size={20}/></button></div>
        <p className="mt-7 text-xs font-semibold uppercase tracking-widest text-slate-500">Your healthcare companion</p>
        <nav aria-label="Health workspace" className="mt-3 grid gap-1">{areas.map(({ name, icon: Icon }) => <button key={name} onClick={() => { setView(name); setDrawer(false); }} aria-current={view === name ? 'page' : undefined} className={`flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${view === name ? 'bg-white font-semibold text-teal-800 shadow-sm' : 'text-slate-600 hover:bg-white/70'} ${focusRing}`}><Icon size={18} aria-hidden="true"/>{name === 'Ask' ? 'Ask demo' : name}{planned[name] && <span className="ml-auto text-[10px] text-slate-500">Planned</span>}</button>)}</nav>
        <div className="mt-7 flex items-center justify-between"><h2 className="text-xs font-semibold uppercase tracking-widest text-slate-500">Conversations</h2><button onClick={newChat} disabled={!connected || busy || !consent} aria-label="New synthetic conversation" className={`rounded-lg p-2 disabled:opacity-40 ${focusRing}`}><Plus size={18}/></button></div>
        <label className="relative mt-3 block"><span className="sr-only">Search conversations</span><Search size={15} aria-hidden="true" className="absolute left-3 top-3 text-slate-400"/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search conversations" className={`w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm ${focusRing}`}/></label>
        <nav aria-label="Conversation history" className="mt-3 min-h-20 flex-1 overflow-y-auto">{visible.map(c => <button key={c.id} disabled={busy} aria-current={active?.id === c.id && view === 'Ask' ? 'true' : undefined} onClick={() => { setActive(c); setView('Ask'); setDrawer(false); }} className={`mb-1 block w-full truncate rounded-lg p-3 text-left text-sm disabled:opacity-50 ${active?.id === c.id ? 'bg-white text-teal-800' : 'text-slate-600 hover:bg-white/60'} ${focusRing}`}>{c.title}</button>)}{!visible.length && <p className="px-2 py-4 text-xs leading-5 text-slate-500">{query ? 'No matching conversations.' : connected ? 'Your conversations will appear here.' : 'Connect to view your private preview history.'}</p>}</nav>
        <div className="mt-5 border-t border-slate-200 pt-4"><Link href="/login" className={`block rounded-lg px-2 py-2 text-sm font-medium ${focusRing}`}>Account & sign in <ChevronRight size={14} className="inline"/></Link><Link href="/help" className={`flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-500 ${focusRing}`}><CircleHelp size={16}/>Help & support</Link></div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-20 items-center justify-between gap-3 border-b border-slate-100 bg-white px-4 sm:px-8"><div className="flex min-w-0 items-center gap-3"><button onClick={() => setDrawer(!drawer)} aria-expanded={drawer} aria-controls="workspace-navigation" aria-label="Open workspace navigation" className={`rounded-lg p-2 lg:hidden ${focusRing}`}><Menu size={22}/></button><div><p className="text-sm font-semibold">{identity.displayName}</p><p className="mt-0.5 text-xs text-slate-500">{identity.descriptor}</p></div></div><span role="status" className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900">{view === 'Ask' ? 'Synthetic preview' : view === 'Family' ? 'Planned' : 'Private records'}</span></header>
        <div className="border-b border-slate-100 bg-white px-5 py-3 text-xs leading-5 text-slate-500"><ShieldCheck size={14} aria-hidden="true" className="mr-1 inline"/>Today, Next, My Health and My Care use your signed-in account. Ask demo is a separate fictional conversation.</div>
        <div id="workspace-content" className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-7 sm:px-8 lg:py-10">
          {view === 'Ask' ? <div className="grid flex-1 gap-6 xl:grid-cols-[minmax(0,1fr)_17rem] xl:items-start"><div className="flex min-w-0 flex-col">
            <section className="mx-auto w-full max-w-3xl"><p className="text-xs font-semibold uppercase tracking-[.18em] text-teal-700">Ask demo</p><h1 className="mt-3 text-3xl font-medium tracking-tight sm:text-4xl">Try a fictional conversation</h1><p className="mt-4 max-w-2xl text-sm leading-6 text-slate-500">Use My Care for your own requests and next steps. This demonstration accepts sample messages only.</p>
              <nav aria-label="Explore seeker journeys" className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: 'Understand a report', href: '/seekers/understand-medical-report' },
                  { label: 'Check symptoms', href: '/seekers/understand-symptom' },
                  { label: 'Improve my health', href: '/seekers/healthier-habits' },
                  { label: 'Find care', href: '/seekers/find-care' },
                ].map(item => <Link key={item.href} href={item.href} className={`flex min-h-12 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-center text-xs font-medium text-slate-700 hover:border-teal-400 hover:text-teal-900 ${focusRing}`}>{item.label}</Link>)}
              </nav>
              <div className="mt-4 rounded-2xl border border-teal-100 bg-teal-50/60 p-4 sm:p-5"><h2 className="text-sm font-semibold">Start with the private preview</h2><p className="mt-2 text-sm leading-6 text-slate-600">This workspace currently supports only an approved fictional two-message dialogue. It cannot provide clinical care, accept real reports or arrange services.</p><label className="mt-4 flex items-start gap-3 text-sm leading-6"><input type="checkbox" checked={consent} disabled={busy} onChange={e => { setConsent(e.target.checked); if (!e.target.checked) { setConnected(false); setCsrf(''); setActive(null); setConversations([]); } }} className="mt-1 size-4 accent-teal-700"/><span>I understand this is a synthetic preview and will not enter personal health information.</span></label><div className="mt-4 flex flex-wrap items-center gap-3"><button onClick={connect} disabled={!consent || busy} className={`rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-40 ${focusRing}`}>{busy ? 'Connecting or working…' : connected ? 'Reconnect preview' : 'Connect private preview'}</button><p role="status" className="text-xs text-slate-500">{connected ? 'Preview session connected' : 'Not connected'}</p></div></div>
              {entryNotice && <p className="mt-4 text-sm text-amber-900">Your incoming question was not inserted: this environment supports fictional test messages only.</p>}
            </section>
            <section aria-label="Current conversation" aria-busy={busy} className="mx-auto mt-6 flex w-full max-w-3xl flex-1 flex-col gap-4">
              {!active ? <div className="rounded-2xl border border-dashed border-slate-200 p-7 text-center"><MessageCircle size={24} className="mx-auto text-teal-700" aria-hidden="true"/><h2 className="mt-3 font-medium">Your conversation starts here</h2><p className="mt-2 text-sm text-slate-500">Connect the preview, then create a conversation.</p><button onClick={newChat} disabled={!connected || busy || !consent} className={`mt-4 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold disabled:opacity-40 ${focusRing}`}>New conversation</button></div> : <><h2 className="text-sm font-medium text-slate-500">{active.title}</h2><div aria-live="polite" aria-relevant="additions text" className="space-y-5">{active.messages.length === 0 && <p className="text-sm text-slate-500">Choose an approved fictional message below to begin.</p>}{active.messages.map(m => <article key={m.id} className={`max-w-[94%] rounded-2xl p-4 text-sm leading-7 sm:max-w-[85%] ${m.role === 'user' ? 'ml-auto bg-teal-800 text-white' : 'border border-slate-200 bg-white'}`}><p className={`mb-1 text-xs font-semibold ${m.role === 'user' ? 'text-teal-100' : 'text-teal-700'}`}>{m.role === 'user' ? 'You · fictional test' : 'WhatsMedi · synthetic'}</p><p className="whitespace-pre-wrap break-words">{m.content}</p><button type="button" onClick={() => void copyMessage(m.id, m.content)} className={`mt-2 rounded px-2 py-1 text-xs underline ${focusRing}`}>{copiedId === m.id ? 'Copied' : 'Copy'}</button></article>)}</div><div ref={messageEnd}/></>}
              {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm leading-6 text-rose-900">{error}<p className="mt-1">Reconnect for session errors. For an interrupted send, use Send again to retry the same draft.</p>{pending.current && <button type="button" disabled={!active || !connected || !consent || busy} onClick={() => void send()} className={`mt-2 rounded-lg border px-3 py-2 font-semibold disabled:opacity-40 ${focusRing}`}>Retry</button>}</div>}
              <form onSubmit={send} className="sticky bottom-2 z-10 mt-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"><label htmlFor="workspace-message" className="sr-only">Approved fictional message</label><textarea id="workspace-message" value={draft} onChange={e => setDraft(e.target.value)} disabled={!active || !connected || !consent || busy} rows={3} placeholder="Choose an approved test message below" className={`w-full resize-y rounded-xl border-0 bg-transparent p-2 text-base outline-none disabled:opacity-50 ${focusRing}`}/><div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3"><span className="px-2 text-xs text-slate-400">Attachments and voice are not available in this preview.</span><button type="submit" disabled={!active || !connected || !consent || busy || !draft.trim()} aria-label="Send approved fictional message" className={`shrink-0 rounded-xl bg-teal-800 p-3 text-white disabled:opacity-40 ${focusRing}`}><ArrowUp size={20} aria-hidden="true"/></button></div></form>
              <div className="grid gap-2 sm:grid-cols-2">{SYNTHETIC_STARTERS.map((text, index) => <button key={text} disabled={!active || !connected || busy || !consent} onClick={() => setDraft(text)} className={`rounded-xl border border-slate-200 bg-white p-3 text-left text-xs leading-5 text-slate-600 disabled:opacity-40 ${focusRing}`}><span className="block font-semibold text-teal-700">Fictional test · {index + 1}</span>{text}</button>)}</div><p className="mb-4 text-center text-xs leading-5 text-slate-400">{identity.brandLine} No diagnosis, treatment, booking or verified care completion is provided by this preview.</p>
            </section>
          </div>
          <aside aria-label="Your health in context" className="hidden h-fit rounded-2xl border border-slate-200 bg-white p-5 xl:sticky xl:top-7 xl:block">
            <div className="flex items-center gap-2"><HeartPulse size={20} aria-hidden="true" className="text-teal-700"/><h2 className="text-sm font-semibold">Your health, in context</h2></div>
            <p className="mt-2 flex items-start gap-2 text-xs leading-5 text-slate-500"><ShieldCheck size={15} aria-hidden="true" className="mt-0.5 shrink-0"/>Only with your permission. This synthetic preview does not access personal records.</p>
            <div className="mt-5 space-y-3">
              <button type="button" onClick={() => setView('Today')} className={`w-full rounded-xl border border-slate-200 p-3 text-left hover:border-teal-300 ${focusRing}`}><span className="block text-sm font-semibold">What matters now</span><span className="mt-1 block text-xs leading-5 text-slate-500">Open your authenticated current-priority view.</span></button>
              <button type="button" onClick={() => setView('Next')} className={`w-full rounded-xl border border-slate-200 p-3 text-left hover:border-teal-300 ${focusRing}`}><span className="block text-sm font-semibold">Your next steps</span><span className="mt-1 block text-xs leading-5 text-slate-500">View verified pending actions after sign-in.</span></button>
              <button type="button" onClick={() => setView('Family')} className={`w-full rounded-xl border border-slate-200 p-3 text-left hover:border-teal-300 ${focusRing}`}><span className="flex items-center gap-2 text-sm font-semibold"><Users size={16} aria-hidden="true" className="text-teal-700"/>My Health Circle™</span><span className="mt-1 block text-xs leading-5 text-slate-500">Planned family and trusted care-team permissions.</span></button>
            </div>
            <Link href="/trust" className={`mt-5 inline-flex items-center gap-2 text-xs font-medium text-teal-800 underline ${focusRing}`}><ShieldCheck size={15}/>Privacy, consent & safety</Link>
          </aside>
          </div> : view === 'Today' || view === 'Next' ? <section className="mx-auto w-full max-w-3xl"><p className="text-xs font-semibold uppercase tracking-widest text-teal-700">Your continuity</p><h1 className="mt-3 text-3xl font-medium">{view === 'Today' ? 'What matters today' : 'Your next steps'}</h1><p className="mt-4 text-sm leading-6 text-slate-500">This read-only view uses your separately authenticated personal account. The fictional preview session does not grant access to it.</p><ContinuityReadback filter={view === 'Today' ? 'now' : 'next'}/></section> : view === 'My Health' || view === 'My Care' ? <PersonalRecordsPanel key={view} view={view === 'My Health' ? 'health' : 'care'} /> : unavailable ? <section className="mx-auto w-full max-w-3xl rounded-3xl border border-slate-200 bg-white p-7 sm:p-10"><span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">Planned workspace area</span><h1 className="mt-5 text-3xl font-medium">{unavailable.title}</h1><p className="mt-4 text-sm leading-7 text-slate-500">{unavailable.description}</p><Link href={unavailable.href} className={`mt-6 inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-teal-800 ${focusRing}`}>{unavailable.label}<ChevronRight size={16}/></Link></section> : null}
        </div>
      </div>
    </div>
  </main>;
}
