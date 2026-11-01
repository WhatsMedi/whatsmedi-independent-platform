import Link from "next/link";
import type { Metadata } from "next";
import { PreviewNotice, PublicPage } from "@/whatsmedi/website/public-site";

export const metadata: Metadata = {
  title: "MediMitra™ | WhatsMedi™",
  robots: { index: false, follow: false },
};

export default function MediMitraPage() {
  return (
    <PublicPage
      eyebrow="MediMitra™ · partner ecosystem"
      title="Growth and distribution, with accountable boundaries."
      summary="MediMitra is WhatsMedi’s partner direction for people who help trusted healthcare services become easier to discover."
    >
      <div className="grid gap-5 md:grid-cols-2">
        <article id="become-wahealthpreneur" className="rounded-2xl border border-slate-200 p-6">
          <h2 className="text-xl font-semibold">Explore MediMitra™</h2>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            Learn how a future partner ecosystem could support responsible provider discovery and activation.
          </p>
        </article>
        <article className="rounded-2xl border border-slate-200 p-6">
          <h2 className="text-xl font-semibold">Become a WAHealthPreneur™</h2>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            Review the partner pathway and register interest only when the governed Early Access flow is available. No activation, income or lead-volume promise is made.
          </p>
          <Link href="/medimitra#become-wahealthpreneur" className="mt-5 inline-flex rounded-xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white">
            Review partner pathway
          </Link>
        </article>
      </div>
      <section className="mt-8 rounded-2xl border border-teal-100 bg-teal-50/60 p-6">
        <h2 className="text-xl font-semibold">Current availability</h2>
        <p className="mt-3 text-sm leading-6 text-slate-700">
          MediMitra network views, earnings tools and partner workspaces are Planned. Partner login remains an existing authentication entry point; approval and membership are required before any workspace access.
        </p>
        <Link href="/login" className="mt-5 inline-flex rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800">
          Partner Login / My WhatsMedi Space
        </Link>
      </section>
      <PreviewNotice />
    </PublicPage>
  );
}
