import Link from "next/link";
import { PreviewNotice, PublicPage } from "@/whatsmedi/website/public-site";
import { buildWhatsAppHandoff } from "@/whatsmedi/messaging/whatsapp-handoff";

type Status = "TESTED" | "DEMO" | "PLANNED" | "UNAVAILABLE";
const outcomes = [
  ["Get Found", "A future local-presence and pharmacy discovery direction, subject to verified profiles and publication approval.", "PLANNED", "/pharmacy"],
  ["Get Customers", "A governed request and discovery journey that keeps pharmacy review and customer confirmation explicit.", "DEMO", "/pharmacy/request"],
  ["Run the Business", "Role-aware operations, request review and value reporting through existing provider contracts.", "TESTED", "/provider"],
  ["Keep Customers", "Refill, reorder and follow-up directions that remain consent-aware and pharmacist-controlled.", "PLANNED"],
  ["Grow Smarter", "A governed digital-growth direction for approved pharmacy teams; no public growth claim is activated.", "TESTED", "/pharmacy"],
] as const;
const sections = [
  ["WhatsMedi Pharmacy Network™", "A future network direction for verified independent pharmacies. Public listings, serviceability and participating-store claims remain disabled until verification and publication gates pass.", "PLANNED"],
  ["Pharmacy Partner™", "Pharmacy owners can review the partner direction and use the existing authenticated onboarding boundary. A public registration does not activate a pharmacy, licence or regulated service.", "TESTED"],
  ["Pharmacy Marketplace™ and Smart Match™", "A discovery concept for matching a request to an eligible, verified pharmacy. The local page does not represent live inventory, coverage or participating stores.", "DEMO"],
  ["Pharmacy OS™", "A direction for request review, fulfilment coordination and operational status. The existing provider workspace remains the accountable operational surface.", "PLANNED"],
  ["Pharmacy AI™", "A governed automation direction for pharmacy teams. It does not prescribe, approve dispensing, make clinical decisions or send autonomous actions.", "PLANNED"],
  ["WhatsApp-first communication", "WhatsApp may be used as an approved communication channel after service configuration, consent and Meta webhook verification. The public page does not claim a live WhatsApp workflow.", "UNAVAILABLE"],
  ["Secure medicine request-to-delivery journey", "The intended sequence is request → pharmacist review → availability or quote → customer confirmation → fulfilment status. No order, payment or delivery is created by this page.", "DEMO"],
  ["Pharmacy CRM and customer retention", "The existing provider workspace and governed service contracts provide the boundary for future customer relationships, permissions and audit evidence.", "TESTED"],
  ["My Pharmacy™, Refills and Reorders", "Refill and reorder are future consent-aware journeys. No previous order history or automatic refill is loaded in this public preview.", "UNAVAILABLE"],
  ["Local Presence™ and reputation management", "A future digital-growth direction for approved business profiles and local visibility. No external profile is changed from this page.", "PLANNED"],
  ["WhatsMedi Value Ledger™", "A provider-facing accounting and activity direction using the existing value-ledger boundary. Public pharmacy metrics are not fabricated here.", "TESTED"],
  ["Pricing and commercial model", "Commercial terms are not published. Pricing, fees, payments and settlement require an approved commercial and operational contract.", "UNAVAILABLE"],
  ["Trust, compliance and FAQs", "Pharmacy workflows require verified roles, applicable licences, consent, auditability and pharmacist accountability. This page is not legal or regulatory advice.", "PLANNED"],
] as const;
const badge = (status: Status) => <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-slate-600">{status}</span>;

export function PharmacyProviderPage() {
  return <PublicPage eyebrow="Provider category · pharmacy · local review" title="Your Pharmacy. Your Brand. Your Customers. Your Growth." summary="A pharmacy-specific WhatsMedi direction for discovery, governed requests, pharmacist review and accountable provider workflows.">
    <div className="flex flex-wrap items-center gap-3">{badge("DEMO")}<p className="text-sm text-slate-600">Local synthetic review only. No live pharmacy network or transaction is active.</p></div>
    <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5" aria-label="Pharmacy business outcomes">{outcomes.map(([title, description, status, href]) => <article key={title} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-start justify-between gap-2"><h2 className="font-semibold">{title}</h2>{badge(status)}</div><p className="mt-3 text-sm leading-6 text-slate-600">{description}</p>{href ? <Link className="mt-auto pt-5 text-sm font-semibold text-teal-700" href={href}>Explore direction</Link> : null}</article>)}</section>
    <section className="mt-10 rounded-2xl border border-slate-200 bg-slate-50 p-6"><p className="text-sm font-medium text-teal-700">Pharmacy partner path</p><h2 className="mt-2 text-2xl font-semibold">A safer path from interest to accountable service.</h2><ol className="mt-5 grid gap-4 text-sm leading-6 text-slate-600 md:grid-cols-4">{["Register interest", "Verify organisation and pharmacist roles", "Configure an approved workflow", "Review, confirm and audit each request"].map((step, index) => <li key={step}><span className="mr-2 font-semibold text-teal-700">{index + 1}.</span>{step}</li>)}</ol><Link href="/early-access/provider_organization" className="mt-6 inline-flex rounded-xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white">Join Pharmacy Network</Link></section>
    <section className="mt-10 grid gap-5 md:grid-cols-2" aria-label="Pharmacy capabilities">{sections.map(([title, body, status]) => <article key={title} className="rounded-2xl border border-slate-200 bg-white p-6"><div className="flex flex-wrap items-start justify-between gap-3"><h2 className="text-xl font-semibold">{title}</h2>{badge(status)}</div><p className="mt-3 text-sm leading-6 text-slate-600">{body}</p></article>)}</section>
    <section className="mt-10 rounded-2xl bg-slate-950 p-6 text-white"><p className="text-sm font-medium text-teal-300">WhatsApp-first, not WhatsApp-only</p><h2 className="mt-2 text-2xl font-semibold">The provider remains accountable at every step.</h2><p className="mt-3 max-w-3xl text-sm leading-6 text-slate-300">WhatsApp can be a familiar communication channel after identity, consent, tenant, webhook and operational controls are approved. It does not replace pharmacist review, secure fulfilment systems or the provider workspace.</p></section>
    <div className="mt-8 flex flex-wrap gap-4"><a href={buildWhatsAppHandoff("provider", "Hello WhatsMedi, I would like to start pharmacy provider onboarding. Please share the approved one-question-at-a-time WhatsApp path.")} target="_blank" rel="noreferrer" aria-label="Start pharmacy provider onboarding on WhatsApp" className="rounded-xl bg-[#25D366] px-4 py-2 text-sm font-semibold text-slate-950">Start pharmacy onboarding on WhatsApp</a><Link href="/pharmacy" className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800">Review pharmacy partner direction</Link><Link href="/pharmacy/request" className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800">Open synthetic request flow</Link><Link href="/early-access/provider_organization" className="rounded-xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white">Join Provider Early Access</Link></div>
    <PreviewNotice />
  </PublicPage>;
}
