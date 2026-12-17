import Link from "next/link";
import { PharmacyNetworkLogo } from "./pharmacy-network-logo";
import { PHARMACY_NETWORK_BRAND } from "./pharmacy-network-brand";
import { PreviewNotice, PublicPage } from "@/whatsmedi/website/public-site";

export const PHARMACY_NETWORK_JOURNEY = [
  ["Get Digital", "Your own digital presence and independent brand."],
  ["Get Verified", "Licence and pharmacist details for independent review."],
  ["Get Compliance Ready", "Regulatory disclosures, stock updates and readiness reminders."],
  ["Get Connected", "Keep your existing billing and stock software."],
  ["Get Listed", "A directory profile after approval."],
  ["Get Discovered", "Information-led local visibility, subject to review."],
  ["Get Engaged", "Consent-based business communication and feedback."],
  ["Get Automated", "Administrative reminders and workflow assistance."],
  ["Get Intelligent", "AI-assisted administrative insights with human review."],
  ["Retain & Grow", "Measure digital engagement and improve your business presence."],
] as const;
export const PHARMACY_NETWORK_OFFERINGS = [
  ["Digital presence", "Individual website, digital identity, public URL and counter QR."],
  ["Regulatory readiness", "Licence and pharmacist disclosures, weekly stock updates, applicable hospital price disclosures and readiness dashboard."],
  ["Software integration", "CSV/Excel stock import and future approved ERP synchronization."],
  ["Customer engagement", "Consent-based communication, feedback and reputation support."],
  ["AI & automation", "Document extraction, administrative reminders and business insights."],
  ["Growth & analytics", "Website and QR engagement, local visibility and Value Ledger."],
  ["Ecosystem connectivity", "Existing provider workspace, approved partner programme and optional seeker connection."],
] as const;
export const PHARMACY_NETWORK_ENTRY = {
  interest: "/join-pharmacy", signIn: "/login", trust: "/trust",
} as const;
export const PHARMACY_PROVIDER_FAQS = [
  ["Will WhatsMedi change my pharmacy name?", "No. Your pharmacy keeps its independent identity and brand."],
  ["Will WhatsMedi own my customers?", "No. The customer–pharmacy relationship remains visible and accountable to the pharmacy."],
  ["Do I have to replace my billing or pharmacy-management system?", "No. WhatsMedi is a digital layer and any integration remains subject to technical and commercial approval."],
  ["Is this a government compliance certificate?", "No. The tools aim to support regulatory readiness; the pharmacy remains responsible for compliance. Applicable requirements and hosting acceptance must be confirmed."],
  ["Can I begin before every advanced integration is connected?", "Register interest first. Activation and public listing remain unavailable until their separate verification and release gates pass."],
  ["Does WhatsMedi sell or deliver medicines?", "No. This technology-only network does not offer medicine ordering, prescription fulfilment, quotation, medicine payments or delivery."],
  ["What will be free?", "The planned introductory offering includes essential website disclosures, a digital identity, basic QR and manual stock updates. Final terms and availability are subject to approval."],
] as const;
const plans = [
  ["Planned free essentials", ["Individual pharmacy website", "Essential disclosure fields", "Digital identity and basic QR", "Manual stock updates", "Basic readiness dashboard"]],
  ["Optional premium technology services", ["Managed disclosure assistance", "Approved ERP synchronization", "Advanced analytics and administrative automation", "Website customization and digital marketing support"]],
] as const;

export function PharmacyProviderPage() {
  return (
    <PublicPage eyebrow="WhatsMedi Pharmacy Network™" title="Every Pharmacy. Digitally Connected."
      summary="A technology-only digital enablement network for independently licensed pharmacies. Initial rollout: Uttar Pradesh.">
      <section className="rounded-3xl bg-[#0c2723] px-6 py-10 text-white sm:px-12" aria-labelledby="pharmacy-hero-heading">
        <PharmacyNetworkLogo />
        <p className="mt-4 text-sm font-semibold tracking-wide text-[#80ddaa]">FOR PHARMACIES · INITIAL UP PROGRAMME</p>
        <h2 id="pharmacy-hero-heading" className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">Get Digital. Get Compliance Ready. Connect. Grow.</h2>
        <p className="mt-5 max-w-2xl text-base leading-7 text-slate-200">Your Pharmacy. Your Brand. Your Customers. Our Technology.</p>
        <p className="mt-3 text-sm text-slate-200">Planned free-first digital readiness offering. Registration of interest is not activation or a compliance guarantee.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={PHARMACY_NETWORK_ENTRY.interest} className="rounded-xl bg-[#25D366] px-5 py-3 text-sm font-semibold text-slate-950">Register Interest — Free</Link>
          <Link href={PHARMACY_NETWORK_ENTRY.signIn} className="rounded-xl border border-white/40 px-5 py-3 text-sm font-semibold text-white">Partner Sign In</Link>
          <a href={PHARMACY_NETWORK_BRAND.askUrl} className="rounded-xl border border-white/40 px-5 py-3 text-sm font-semibold text-white">Ask WhatsMedi</a>
        </div>
        <ol className="mt-8 grid gap-x-8 sm:grid-cols-2">
          {PHARMACY_NETWORK_JOURNEY.map(([title, description], i) => (
            <li key={title} className="flex gap-3 border-t border-white/15 py-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#185344] font-semibold text-[#aae7ca]">{i + 1}</span>
              <div><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm text-slate-200">{description}</p></div>
            </li>
          ))}
        </ol>
      </section>
      <section className="mt-12" aria-labelledby="offer-heading">
        <p className="text-sm font-semibold text-teal-700">Proposed pharmacy technology capabilities</p>
        <h2 id="offer-heading" className="mt-2 text-3xl font-semibold">One digital layer for your pharmacy.</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PHARMACY_NETWORK_OFFERINGS.map(([title, description]) => (
            <article key={title} className="rounded-2xl border border-slate-200 p-5">
              <h3 className="font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="mt-12 grid gap-5 md:grid-cols-2" aria-label="Proposed technology plans">
        {plans.map(([title, items]) => (
          <article key={title} className="rounded-2xl border border-teal-200 bg-teal-50 p-6">
            <h2 className="text-xl font-semibold">{title}</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-slate-700">{items.map(item => <li key={item}>{item}</li>)}</ul>
            <p className="mt-4 text-xs text-slate-600">Availability and final terms subject to approval. No medicine-sale charges.</p>
          </article>
        ))}
      </section>
      <section className="mt-12 rounded-2xl bg-slate-950 p-6 text-white">
        <h2 className="text-xl font-semibold">Technology provider, not a pharmacy.</h2>
        <p className="mt-3 text-sm leading-6 text-slate-300">WhatsMedi does not own pharmacy stock, sell medicines, dispense, take medicine orders, collect medicine payments or arrange fulfilment through this network. Pharmacy owners remain responsible for lawful operation. No government endorsement or inspection clearance is implied.</p>
        <Link href={PHARMACY_NETWORK_ENTRY.trust} className="mt-4 inline-block text-sm font-semibold text-teal-300">Trust & privacy</Link>
      </section>
      <section className="mt-12" aria-label="Pharmacy partner questions">
        <h2 className="text-2xl font-semibold">Clear answers before you begin.</h2>
        <dl className="mt-5 grid gap-4 md:grid-cols-2">{PHARMACY_PROVIDER_FAQS.map(([question, answer]) => (
          <div key={question} className="rounded-xl bg-slate-50 p-4"><dt className="font-semibold">{question}</dt><dd className="mt-2 text-sm leading-6 text-slate-600">{answer}</dd></div>
        ))}</dl>
      </section>
      <PreviewNotice />
    </PublicPage>
  );
}
