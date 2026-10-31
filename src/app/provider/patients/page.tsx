import Link from 'next/link'
import { getCurrentAccount } from '@/lib/auth/account'

const channels = [
  { name: 'Instagram', icon: '?', description: 'DMs, comments and social enquiries' },
  { name: 'Facebook', icon: 'f', description: 'Messenger, page and campaign enquiries' },
  { name: 'WhatsApp', icon: '?', description: 'Conversations, QR and click-to-chat' },
  { name: 'Website', icon: '?', description: 'Forms, chat and appointment enquiries' },
  { name: 'Google Business Profile', icon: 'G', description: 'Calls, messages and profile enquiries' },
  { name: 'Phone', icon: '?', description: 'Inbound and outbound calls' },
  { name: 'Email', icon: '@', description: 'Email enquiries and referrals' },
  { name: 'QR / Walk-in', icon: '?', description: 'Physical and QR-to-care acquisition' },
  { name: 'Referral', icon: '?', description: 'Patient and professional referrals' },
  { name: 'Partner', icon: '?', description: 'Institutional and ecosystem partners' },
]

export default async function ProviderPeoplePage() {
  const account = await getCurrentAccount()

  return (
    <main className="min-h-screen bg-[#f7f9fc] text-slate-900">
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
          <div className="border-b border-slate-200 px-6 py-5">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">WhatsMedi</div>
            <div className="mt-1 text-xl font-semibold tracking-tight">Provider OS</div>
          </div>

          <nav className="space-y-7 px-4 py-6">
            <section>
              <div className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Workspace</div>
              <Link href="/provider" className="mt-2 block rounded-xl px-3 py-2.5 text-sm text-slate-600 hover:bg-slate-50">Today</Link>
              <div className="rounded-xl bg-slate-900 px-3 py-2.5 text-sm font-medium text-white">People & Leads</div>
            </section>

            <section>
              <div className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Relationships</div>
              <Link href="/provider/patients" className="mt-2 block rounded-xl bg-slate-100 px-3 py-2.5 text-sm font-medium text-slate-900">People</Link>
              <Link href="/provider/patients" className="block rounded-xl px-3 py-2.5 text-sm text-slate-600 hover:bg-slate-50">Patients</Link>
              <div className="rounded-xl px-3 py-2.5 text-sm text-slate-500">Families</div>
              <div className="rounded-xl px-3 py-2.5 text-sm text-slate-500">Referrals</div>
            </section>

            <section>
              <div className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Communication</div>
              <div className="mt-2 rounded-xl px-3 py-2.5 text-sm text-slate-500">Unified Inbox</div>
              <div className="rounded-xl px-3 py-2.5 text-sm text-slate-500">Campaigns</div>
            </section>
          </nav>
        </aside>

        <section className="min-w-0 flex-1">
          <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
            <div className="flex items-center gap-4 px-5 py-4 lg:px-8">
              <div className="min-w-0 flex-1">
                <input
                  className="w-full max-w-2xl rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none placeholder:text-slate-400 focus:border-slate-400"
                  placeholder="Search people, leads, phone, WhatsApp..."
                />
              </div>
              <button className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white">+ Create</button>
              <button className="hidden rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-600 sm:block">Alerts</button>
            </div>
          </header>

          <div className="mx-auto max-w-7xl px-5 py-8 lg:px-8">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div>
                <div className="text-sm font-medium text-slate-500">Relationships</div>
                <h1 className="mt-1 text-3xl font-semibold tracking-tight">People & Leads</h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                  One relationship layer for every enquiry, regardless of where it started.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
                <span className="font-medium text-slate-900">{account.account.name}</span>
                <span className="mx-2 text-slate-300">�</span>
                {account.role}
              </div>
            </div>

            <section className="mt-8">
              <div className="mb-4">
                <h2 className="text-lg font-semibold">Lead Sources</h2>
                <p className="mt-1 text-sm text-slate-500">Connect every acquisition channel to one unified relationship record.</p>
              </div>

              <div className="space-y-3">
                {channels.map((channel) => (
                  <div
                    key={channel.name}
                    className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 hover:shadow-sm"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-lg font-semibold text-slate-700">
                      {channel.icon}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-slate-900">{channel.name}</div>
                      <div className="mt-0.5 text-sm text-slate-500">{channel.description}</div>
                    </div>

                    <div className="hidden items-center gap-2 sm:flex">
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-500">
                        Ready to connect
                      </span>
                      <button className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50">
                        Configure
                      </button>
                    </div>

                    <span className="text-slate-300 sm:hidden">�</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-2xl">?</div>
                <h2 className="mt-5 text-lg font-semibold">No people or leads yet</h2>
                <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
                  Connect a channel or create your first relationship. Every enquiry will eventually flow through
                  Lead ? Person ? Patient ? Care Relationship.
                </p>
                <button className="mt-5 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-medium text-white">
                  Create first relationship
                </button>
              </div>
            </section>
          </div>
        </section>
      </div>
    </main>
  )
}
