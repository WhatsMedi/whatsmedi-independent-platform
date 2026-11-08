import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { HomepageComposer } from "@/app/homepage-composer";
import { MedCareGPTActions } from "./medcaregpt-actions";
import { MEDCAREGPT_ATTRIBUTION, MEDCAREGPT_EXPERIENCES } from "@/whatsmedi/website/medcaregpt-content";
import { WHATSMEDI_BRAND_ASSETS } from '@/whatsmedi/website/brand-assets';

export const metadata: Metadata = {
  title: "MedCareGPT™ — Healthcare AI by WhatsMedi™",
  description: "A governed healthcare AI presentation powered by WhatsMedi™.",
};

export default function MedCareGPTPage() {
  return (
    <main className="min-h-screen bg-white text-slate-950">
      <header className="border-b border-slate-100 bg-white">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link href="/medcaregpt" aria-label="MedCareGPT home" className="shrink-0">
            <Image src={WHATSMEDI_BRAND_ASSETS.websiteLight} alt="WhatsMedi — Healthcare on WhatsApp" width={1600} height={400} priority className="h-10 w-auto object-contain" />
          </Link>
          <Link href="/" className="text-sm font-medium text-slate-700 hover:text-teal-700">WhatsMedi platform</Link>
        </div>
      </header>

      <section className="border-b border-slate-100 bg-[#fcfefd] px-5 py-16 sm:px-8 sm:py-24">
        <div className="mx-auto max-w-4xl text-center">
          <p className="text-sm font-medium text-teal-700">{MEDCAREGPT_ATTRIBUTION}</p>
          <h1 className="mt-4 text-4xl font-medium tracking-tight sm:text-6xl">Healthcare intelligence with accountable boundaries.</h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-slate-600">A dedicated AI-first experience for questions, knowledge, report preparation, clinician assistance and governed healthcare workflows.</p>
          <HomepageComposer />
          <MedCareGPTActions />
          <p className="mx-auto mt-4 max-w-xl text-xs leading-5 text-slate-500">The composer continues to the existing authenticated WhatsMedi workspace. It does not provide diagnosis, treatment or autonomous clinical decisions.</p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20" aria-labelledby="medcaregpt-experiences">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-teal-700">One governed intelligence layer</p>
          <h2 id="medcaregpt-experiences" className="mt-2 text-3xl font-semibold tracking-tight">Built for the healthcare moments that need clarity.</h2>
        </div>
        <div className="mt-10 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {MEDCAREGPT_EXPERIENCES.map((experience) => (
            <article key={experience.title} className="border-t border-slate-200 pt-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">{experience.availability}</p>
              <h3 className="mt-3 text-xl font-semibold">{experience.title}</h3>
              <p className="mt-3 text-sm leading-6 text-slate-600">{experience.summary}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="border-y border-slate-100 bg-slate-50 px-5 py-16 sm:px-8">
        <div className="mx-auto grid max-w-7xl gap-8 md:grid-cols-2">
          <div>
            <p className="text-sm font-medium text-teal-700">Governed by WhatsMedi™</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">The same identity, consent and safety foundation.</h2>
          </div>
          <p className="text-sm leading-7 text-slate-600">MedCareGPT is the shared intelligence engine behind WhatsMedi Health, Clinical Copilot, WhatsMedi One and the Healthcare AI Platform. Supported experiences use the existing governed interfaces; unavailable capabilities remain clearly labelled.</p>
        </div>
      </section>

      <footer className="border-t border-slate-200 px-5 py-8 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <p><strong className="text-slate-950">{MEDCAREGPT_ATTRIBUTION}</strong></p>
          <Link href="/products/medcaregpt" className="font-medium text-teal-700 hover:text-teal-800">About the shared intelligence engine</Link>
        </div>
      </footer>
    </main>
  );
}
