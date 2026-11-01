import Link from "next/link";
import type { ReactNode } from "react";
import { PublicHeader } from "@/whatsmedi/website/public-header";
import { PublicFooter } from "@/whatsmedi/website/public-footer";

const links = [["Products", "/products"], ["Seekers", "/seekers"], ["Providers", "/providers"], ["Solutions", "/solutions"], ["AI & Developers", "/ai-platform"], ["Resources", "/resources"], ["Trust", "/trust"], ["Company", "/about"]] as const;

export function PublicSiteShell({ children }: { children: ReactNode }) {
  return <main className="min-h-screen bg-white text-slate-950">
    <PublicHeader />
    {children}
    <PublicFooter />
  </main>;
}

export function PublicPage({ eyebrow, title, summary, children }: { eyebrow: string; title: string; summary: string; children: ReactNode }) {
  return <PublicSiteShell><section className="border-b border-slate-100 bg-slate-50"><div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20"><nav aria-label="Breadcrumb" className="text-xs text-slate-500"><Link href="/" className="hover:text-teal-700">Home</Link><span aria-hidden="true"> / </span><span>{eyebrow}</span></nav><p className="mt-5 text-sm font-medium text-teal-700">{eyebrow}</p><h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">{title}</h1><p className="mt-5 max-w-2xl text-base leading-7 text-slate-600">{summary}</p></div></section><div className="mx-auto max-w-7xl px-5 py-16 sm:px-8">{children}</div></PublicSiteShell>;
}

export function PreviewNotice() { return <aside className="mt-12 rounded-2xl border border-teal-100 bg-teal-50 p-5 text-sm leading-6 text-slate-700"><p className="font-semibold text-slate-950">Private synthetic preview only</p><p className="mt-1">WhatsMedi does not provide live clinical AI, diagnosis, treatment, booking, provider actions, or WhatsApp messaging through these public pages.</p></aside>; }

export function Journey({ title, steps }: { title: string; steps: readonly string[] }) { return <article className="rounded-2xl border border-slate-200 p-6"><h2 className="text-xl font-semibold">{title}</h2><ol className="mt-4 space-y-3 text-sm leading-6 text-slate-600">{steps.map((step, index) => <li key={step}><span className="mr-2 font-medium text-teal-700">{index + 1}.</span>{step}</li>)}</ol></article>; }
