import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicPage } from '@/whatsmedi/website/public-site';
import { buildWhatsAppHandoff, WHATSMEDI_WHATSAPP_DISPLAY_NUMBER } from '@/whatsmedi/messaging/whatsapp-handoff';

export const metadata: Metadata = { title: 'Healthcare on WhatsApp | WhatsMedi', robots: { index: false, follow: false } };
const entries = [
  { intent: 'seeker', title: 'For you & your family', description: 'Start with your health question or care need. Personal records and family access require separate identity and consent.', fallback: '/whatsmedi-ai' },
  { intent: 'provider', title: 'For healthcare providers', description: 'Start provider registration. Professional credentials, organisation membership and service activation remain separate checks.', fallback: '/signup?role=provider' },
  { intent: 'developer', title: 'For developers & integration partners', description: 'Discuss an integration need. Opening WhatsApp does not create API credentials or grant access to healthcare data.', fallback: '/ai-platform' },
  { intent: 'medimitra', title: 'For MediMitra partners', description: 'Explore the partner pathway. Participation and any commercial capabilities depend on their release and eligibility.', fallback: '/medimitra' },
] as const;

export default function WhatsAppEntryPage() {
  return <PublicPage eyebrow="Healthcare on WhatsApp" title="One WhatsMedi conversation. Your healthcare starting point." summary="WhatsMedi™ Health Assistant — Your Personal Health & Healthcare Companion. Start from your own WhatsApp using our single WhatsMedi number.">
    <section className="rounded-2xl border border-teal-200 bg-teal-50 p-6"><h2 className="text-2xl font-semibold">{WHATSMEDI_WHATSAPP_DISPLAY_NUMBER}</h2><p className="mt-3 text-sm text-slate-700">Review the greeting in WhatsApp and send it yourself. Opening the chat does not sign you into the website.</p><a href={buildWhatsAppHandoff('general', 'Hi')} className="mt-5 inline-flex rounded-xl bg-[#25D366] px-5 py-3 font-semibold text-slate-950">Start on WhatsApp</a><p className="mt-4 text-sm">Automated AI replies and two-way onboarding are not connected yet. Check <Link href="/status" className="underline">service availability</Link>. Do not rely on this chat for urgent care.</p></section>
    <div className="mt-8 grid gap-5 md:grid-cols-2">{entries.map(entry => <section key={entry.intent} className="rounded-2xl border p-6"><h2 className="text-xl font-semibold">{entry.title}</h2><p className="mt-3 text-sm leading-6 text-slate-600">{entry.description}</p><a href={buildWhatsAppHandoff(entry.intent)} className="mt-5 inline-flex rounded-lg bg-[#25D366] px-4 py-3 font-semibold text-slate-950">Continue on WhatsApp</a><Link href={entry.fallback} className="ml-3 mt-3 inline-block py-3 text-sm text-teal-800 underline">Explore secure web</Link></section>)}</div>
    <section className="mt-8 rounded-2xl border p-6"><h2 className="text-xl font-semibold">How the relationship continues</h2><ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-6 text-slate-700"><li>Start a conversation and choose the path that fits your need.</li><li>Complete identity and purpose-specific consent through a released, verified flow.</li><li>Review a supported next step before any healthcare action is taken.</li><li>Continue with an eligible provider and return for status and follow-up when those services are available.</li></ol><p className="mt-4 text-sm text-slate-600">This describes the intended journey. Messaging, model replies, bookings and fulfilment each need their own verified connection; a WhatsApp link alone does not activate them.</p></section>
  </PublicPage>;
}
