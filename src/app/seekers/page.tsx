import { PlgJourney } from "@/whatsmedi/website/plg-journey";
import type { Metadata } from "next";
import Link from "next/link";
import { SEEKER_JOURNEYS } from "@/whatsmedi/website/public-catalog";
import { SEEKER_SERVICE_HEADS, SEEKER_DELIVERY_MODES } from "@/whatsmedi/website/seeker-srs-catalog";
import { Journey, PreviewNotice, PublicPage } from "@/whatsmedi/website/public-site";
import {
  SEEKER_CONSENT_GUARDRAIL,
  SEEKER_SAFE_PATH,
  SEEKER_URGENT_CARE_NOTICE,
} from "@/whatsmedi/website/seeker-public-contract";
import { ContinuityReadback } from "./continuity-readback";

export const metadata: Metadata = {
  title: "For Seekers & Families | WhatsMedi™",
  description: "Ask WhatsMedi. Understand your health, choose your next step and get support following through. Explore the eight seeker journeys and their availability.",
  robots: { index: false, follow: false },
};

/**
 * Public experience overview only. Product scope is distinguished from live availability.
 * Preserve the eight frozen journey routes and the existing consent-aware continuity engine.
 */
const SEEKER_WORKSPACE = [
  { name: "Ask", description: "One conversation for questions, symptoms, reports and care navigation." },
  { name: "Today", description: "What matters now: current priorities, reminders and pending care." },
  { name: "Next", description: "Understand an appropriate, safe and authorised next step." },
  { name: "My Health", description: "A consent-aware view of records, trends, health goals and progress." },
  { name: "My Care", description: "Care requests, appointments, providers, services and verified outcomes." },
  { name: "Family", description: "Family care and My Health Circle, with separate permissions for each person." },
] as const;

const HEALTH_CAPABILITIES = [
  {
    title: "Everyday health & fitness",
    note: "Daily habit companion",
    description: "Nutrition, movement, sleep, stress, healthy habits, preventive health and practical progress reviews.",
  },
  {
    title: "Understand your health",
    note: "MedCareGPT intelligence",
    description: "Plain-language information, symptom safety checks, report explanations, medicines and clinician-visit preparation.",
  },
  {
    title: "Personal health continuity",
    note: "Health OS + Health Orbit",
    description: "Authorised health context, health records, medication lists, trends, care history, corrections and provenance.",
  },
  {
    title: "Long-term health conditions",
    note: "BeatNCD and guided programmes",
    description: "Diabetes, blood pressure, metabolic health, thyroid, prevention and other clinically governed follow-up pathways.",
  },
  {
    title: "Family & My Health Circle™",
    note: "People and care teams you trust",
    description: "Separate family profiles, caregivers, trusted clinicians and providers, delegated tasks and controlled information sharing.",
  },
  {
    title: "Proactive follow-through",
    note: "Today + Next + follow-up",
    description: "Permission-based reminders, care gaps, report follow-up, appointment preparation and relevant next actions.",
  },
] as const;

const CARE_SERVICES = [
  { label: "Doctors & specialists", detail: "Understand whom to consult, discover an appropriate provider and request care." },
  { label: "Diagnostics & imaging", detail: "Navigate tests, collection, reports and relevant follow-up." },
  { label: "Pharmacy & medicines", detail: "Prescription-aware requests, pharmacist review, quotes, fulfilment and refills." },
  { label: "Hospitals & clinics", detail: "Find and coordinate suitable healthcare services." },
  { label: "Homecare & rehabilitation", detail: "Explore nursing, physiotherapy, home visits and care coordination." },
  { label: "Emergency navigation", detail: "Recognise urgency and promptly seek appropriate emergency services." },
] as const;

export default function SeekersPage() {
  return (
    <PublicPage
      eyebrow="For seekers and families"
      title="Your health. Just ask."
      summary="WhatsMedi™ — Your Personal Health & Healthcare Companion. Understand your health. Choose your next step. Get support following through. Ask WhatsMedi · WhatsMedi se pooch lo."
    >
      <section aria-labelledby="seeker-start" className="rounded-3xl border border-teal-100 bg-gradient-to-br from-teal-50 via-white to-sky-50 p-6 sm:p-9">
        <p className="text-xs font-semibold uppercase tracking-wider text-teal-800">Healthcare on WhatsApp</p>
        <h2 id="seeker-start" className="mt-3 max-w-2xl text-2xl font-semibold tracking-tight sm:text-3xl">One question can be the start of a healthier everyday life.</h2>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-700 sm:text-base">
          Ask about health and fitness, better habits, symptoms, reports, medicines, family care or finding healthcare.
          WhatsMedi is designed to connect an understandable answer with a safe next step and, when supported, an authorised healthcare action.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/whatsmedi-ai" className="inline-flex min-h-11 items-center rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">
            Explore Ask WhatsMedi
          </Link>
          <Link href="/seekers/healthier-habits" className="inline-flex min-h-11 items-center rounded-xl border border-teal-200 bg-white px-5 py-3 text-sm font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">
            Everyday health & fitness
          </Link>
        </div>
        <p className="mt-4 text-xs leading-5 text-slate-600">
          Current availability: private synthetic preview. Public clinical AI, real provider booking and live WhatsApp care workflows are not enabled.
        </p>
      </section>

      <section aria-labelledby="eight-seeker-journeys" className="mt-12">
        <div className="max-w-3xl">
          <p className="text-sm font-medium text-teal-700">Start with what you need</p>
          <h2 id="eight-seeker-journeys" className="mt-2 text-2xl font-semibold">Eight ways to begin. One connected journey.</h2>
          <p className="mt-2 text-sm leading-7 text-slate-600">
            These are the eight approved public seeker journeys. They are future service directions and currently do not imply a live clinical service.
          </p>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SEEKER_JOURNEYS.map(([slug, title, description], index) => (
            <Link key={slug} href={`/seekers/${slug}`} className="group flex min-h-44 flex-col rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-teal-400 hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">
              <span className="text-xs font-semibold text-teal-700">{String(index + 1).padStart(2, "0")}</span>
              <h3 className="mt-3 text-base font-semibold leading-6 text-slate-950 group-hover:text-teal-800">{title}</h3>
              <p className="mt-2 text-xs leading-5 text-slate-600">{description}</p>
              <span className="mt-auto pt-4 text-xs font-semibold text-teal-700">Explore journey <span aria-hidden="true">→</span></span>
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="seeker-workspace" className="mt-14">
        <p className="text-sm font-medium text-teal-700">The returning seeker</p>
        <h2 id="seeker-workspace" className="mt-2 text-2xl font-semibold">One personal health workspace.</h2>
        <p className="mt-2 max-w-3xl text-sm leading-7 text-slate-600">
          The six agreed destinations connect a conversation with authorised personal health context and real care continuity.
          This is the target signed-in experience, not a claim that every destination is live.
        </p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SEEKER_WORKSPACE.map((item) => (
            <article key={item.name} className="rounded-2xl border border-slate-200 p-5">
              <h3 className="font-semibold text-slate-950">{item.name}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{item.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="seeker-capabilities" className="mt-14">
        <p className="text-sm font-medium text-teal-700">A lifetime health companion</p>
        <h2 id="seeker-capabilities" className="mt-2 text-2xl font-semibold">More than a chatbot. More than a care directory.</h2>
        <p className="mt-2 max-w-3xl text-sm leading-7 text-slate-600">
          MedCareGPT™ is the shared intelligence beneath Ask WhatsMedi, while Health OS, consent and verified operational events retain the authoritative record.
        </p>
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {HEALTH_CAPABILITIES.map((item) => (
            <article key={item.title} className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
              <p className="text-xs font-medium text-teal-700">{item.note}</p>
              <h3 className="mt-2 text-lg font-semibold">{item.title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{item.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="service-heads" aria-labelledby="seeker-service-heads" className="mt-14 scroll-mt-20">
        <p className="text-sm font-medium text-teal-700">SSRS-01 · Seeker service scope</p>
        <h2 id="seeker-service-heads" className="mt-2 text-2xl font-semibold">16 service heads. One personal healthcare relationship.</h2>
        <p className="mt-2 max-w-3xl text-sm leading-7 text-slate-600">
          These describe the approved service catalogue structure, not currently bookable services.
          Each area begins with truthful information; protected records, provider enquiries and transactions
          are unlocked individually only after identity, consent and the relevant release gates.
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SEEKER_SERVICE_HEADS.map(item => <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-teal-700">{item.id}</p>
              <span className="text-[11px] text-slate-500">{item.lead}</span>
            </div>
            <h3 className="mt-2 text-sm font-semibold leading-6 text-slate-950">{item.title}</h3>
            <p className="mt-2 text-xs leading-5 text-slate-600">{item.summary}</p>
          </article>)}
        </div>
      </section>
      <section aria-labelledby="seeker-delivery-modes" className="mt-12">
        <h2 id="seeker-delivery-modes" className="text-2xl font-semibold">Five ways WhatsMedi supports a seeker</h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SEEKER_DELIVERY_MODES.map(mode => <article key={mode.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold text-teal-700">{mode.id}</p>
            <h3 className="mt-2 text-sm font-semibold">{mode.title}</h3>
            <p className="mt-2 text-xs leading-5 text-slate-600">{mode.summary}</p>
          </article>)}
        </div>
        <p className="mt-4 text-xs leading-6 text-slate-600">
          Delivery modes are not release permissions. Master SRS v3.4 provider tiers apply independently:
          T0 information; T1 verified enquiry; T2 human-confirmed transaction; T3 separately approved integration.
          No AI message or sent enquiry is proof of a booking or completed care.
        </p>
      </section>

      <section aria-labelledby="seeker-care-services" className="mt-14">
        <p className="text-sm font-medium text-teal-700">Connected healthcare, where supported</p>
        <h2 id="seeker-care-services" className="mt-2 text-2xl font-semibold">From a question to appropriate care.</h2>
        <p className="mt-2 max-w-3xl text-sm leading-7 text-slate-600">
          The target CareNetwork connects seekers to verified healthcare professionals and services without requiring them to know the correct provider category before asking.
          Booking, quotations, stock, availability, payments and fulfilment must come from real authorised systems, never invented AI responses.
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CARE_SERVICES.map((service) => (
            <article key={service.label} className="rounded-xl border border-slate-200 p-4">
              <h3 className="font-semibold">{service.label}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{service.detail}</p>
            </article>
          ))}
        </div>
        <Link href="/seekers/find-care" className="mt-5 inline-flex text-sm font-semibold text-teal-700 hover:underline">Explore Find and Navigate Care <span aria-hidden="true" className="ml-1">→</span></Link>
      </section>

      <section aria-labelledby="seeker-truth" className="mt-14 grid gap-5 lg:grid-cols-2">
        <Journey title="How a governed seeker journey works" steps={SEEKER_SAFE_PATH} />
        <article className="rounded-2xl border border-slate-200 p-6">
          <h2 id="seeker-truth" className="text-xl font-semibold">Designed for trustworthy continuity</h2>
          <p className="mt-3 text-sm leading-6 text-slate-600">{SEEKER_CONSENT_GUARDRAIL}</p>
          <p className="mt-4 text-sm leading-6 text-slate-600">
            My Health Circle is permission-controlled. Adding a family member or a provider never automatically shares medical records.
            AI information is not a diagnosis; a proposed booking or order is not a completed healthcare action.
          </p>
          <Link href="/trust" className="mt-5 inline-flex text-sm font-semibold text-teal-700 hover:underline">Trust, privacy & safety <span aria-hidden="true" className="ml-1">→</span></Link>
        </article>
      </section>

      <section aria-labelledby="continuity-heading" className="mt-14">
        <h2 id="continuity-heading" className="text-2xl font-semibold">Today and Next, only with your permission.</h2>
        <p className="mt-2 max-w-3xl text-sm leading-7 text-slate-600">
          Your authorised continuity view may show verified current items and next actions when a session and supporting backend are available.
          Unavailable data must never be replaced by fictional reminders or care status.
        </p>
        <ContinuityReadback />
      </section>

      <aside className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-slate-800" aria-label="Urgent care notice">
        {SEEKER_URGENT_CARE_NOTICE}
      </aside>
      <PlgJourney audience="seeker" />
      <PreviewNotice />
    </PublicPage>
  );
}
