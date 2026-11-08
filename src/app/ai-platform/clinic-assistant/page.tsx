import type { Metadata } from 'next'
import { ClinicAssistantBuilder } from './builder'

export const metadata: Metadata = { title: 'AI Clinic Assistant Builder | WhatsMedi™', robots: { index: false, follow: false } }

export default function ClinicAssistantBuilderPage() {
  return <main className="mx-auto min-h-screen max-w-5xl px-6 py-16 sm:px-10"><p className="text-sm font-semibold text-teal-700">WhatsMedi Healthcare AI Platform™</p><h1 className="mt-4 text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl">Build one governed clinic assistant.</h1><p className="mt-5 max-w-2xl text-base leading-7 text-slate-600">A restricted synthetic builder for approved developer organisations. Access, project ownership and every persisted version are checked server-side.</p><ClinicAssistantBuilder /></main>
}
