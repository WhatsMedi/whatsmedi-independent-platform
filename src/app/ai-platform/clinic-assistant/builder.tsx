'use client'

import { useState } from 'react'

const defaultPlan = { template: 'synthetic-clinic-assistant', version: 1, config: { displayName: 'Synthetic Clinic', introduction: 'This assistant shares approved clinic information and routes people to a human team.', approvedServices: ['General clinic information'], openingHours: 'Mon-Fri 09:00-17:00', humanHandoffLabel: 'A human clinic team member can follow up.' } }

export function ClinicAssistantBuilder() {
  const [projectId, setProjectId] = useState<string>()
  const [message, setMessage] = useState('What are your opening hours?')
  const [result, setResult] = useState<string>('')
  const [error, setError] = useState<string>('')
  const [busy, setBusy] = useState(false)
  async function create() {
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/ai-platform/clinic-assistants', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'create', idempotencyKey: `clinic-${Date.now()}`, plan: defaultPlan }) })
      const data = await response.json() as { project?: { id: string }; error?: string }
      if (!response.ok || !data.project) throw new Error(data.error ?? 'Developer authorization or builder persistence is unavailable.')
      setProjectId(data.project.id); setResult('Validated synthetic assistant configuration.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Builder unavailable.') } finally { setBusy(false) }
  }
  async function preview() {
    if (!projectId) return
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/ai-platform/clinic-assistants', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'preview', projectId, message }) })
      const data = await response.json() as { response?: string; error?: string }
      if (!response.ok || !data.response) throw new Error(data.error ?? 'Preview unavailable.')
      setResult(data.response)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Preview unavailable.') } finally { setBusy(false) }
  }
  return <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8" aria-labelledby="clinic-builder-title">
    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700">Protected developer preview</p>
    <h2 id="clinic-builder-title" className="mt-2 text-2xl font-semibold text-slate-950">Synthetic AI Clinic Assistant</h2>
    <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">Configure one versioned, template-constrained clinic assistant. It shares approved information and human handoff guidance only. Diagnosis, prescribing, records, payments, live WhatsApp and arbitrary code are unavailable.</p>
    <div className="mt-6 flex flex-wrap gap-3"><button type="button" onClick={create} disabled={busy} className="rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">Validate and create preview</button>{projectId&&<span className="rounded-full bg-teal-50 px-4 py-3 text-sm text-teal-800">Project {projectId.slice(0, 8)}…</span>}</div>
    {projectId&&<div className="mt-6 flex flex-col gap-3 sm:flex-row"><label className="sr-only" htmlFor="clinic-preview-message">Preview question</label><input id="clinic-preview-message" value={message} onChange={(event) => setMessage(event.target.value)} className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm" /><button type="button" onClick={preview} disabled={busy} className="rounded-xl border border-teal-700 px-4 py-3 text-sm font-semibold text-teal-800 disabled:opacity-50">Run bounded preview</button></div>}
    {result&&<p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-700" role="status">{result}</p>}
    {error&&<p className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-800" role="alert">{error}</p>}
  </section>
}
