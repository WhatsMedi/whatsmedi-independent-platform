import Link from 'next/link';
import { Activity } from 'lucide-react';
import { MetricCard } from '@/components/dashboard/metric-card';
import type { DashboardDefinition } from '@/whatsmedi/provider-experience/composer';
import type { ProviderExperienceContext } from '@/whatsmedi/provider-experience/service';
export function ProviderDashboard({
  context,
  dashboard,
}: {
  context: ProviderExperienceContext;
  dashboard: DashboardDefinition;
}) {
  const labels: Record<string, string> = {
    patientsMessaged: 'Patients messaged',
    appointmentsRecorded: 'Appointments recorded',
    appointmentsCompleted: 'Appointments completed',
    followUpsRecorded: 'Follow-ups recorded',
    followUpsCompleted: 'Follow-ups completed',
  };
  const ledger = dashboard.valueLedger;
  const date = (value: string) => Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : '';
  const exportRows = ledger ? Object.entries(ledger.metrics)
    .filter(([key, count]) => Object.hasOwn(labels, key) && Number.isFinite(count))
    .map(([key, count]) => [date(ledger.start), date(ledger.end), labels[key], count].join(',')) : [];
  return (
    <>
      <header className="rounded-3xl bg-slate-900 p-7 text-white">
        <p className="text-sm text-teal-300">
          My WhatsMedi Space™ · {context.providerType.replaceAll('_', ' ')}
        </p>
        <h1 className="mt-3 text-3xl font-semibold">
          {context.organisationName}
        </h1>
        <p className="mt-2 text-slate-300">
          {dashboard.title} · {context.role.replaceAll('_', ' ')}
        </p>
        <p className="mt-4 text-sm">
          {context.entitlements.digitalClinic
            ? `Trial through ${new Date(context.entitlements.trialEndsAt).toLocaleDateString('en-IN', { timeZone: 'UTC' })}`
            : 'Trial inactive — contact your account owner'}
        </p>
      </header>
      <nav aria-label="WhatsMedi One workspace" className="flex flex-wrap gap-3">
        {dashboard.navigation.map((item) => (
          <Link
            className="rounded-lg border bg-white px-4 py-3"
            key={item.href}
            href={item.href}
          >
            {item.label} →
          </Link>
        ))}
      </nav>
      <section className="grid gap-4 sm:grid-cols-3">
        {dashboard.summaryCards.map((card) => (
          <MetricCard
            key={card.id}
            title={card.label}
            value={String(card.value)}
            icon={Activity}
          />
        ))}
      </section>
      <section className="grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border bg-white p-6">
          <h2 className="text-xl font-semibold">Needs your attention</h2>
          {dashboard.attentionItems.length ? (
            dashboard.attentionItems.map((item) => (
              <p className="mt-3" key={item.id}>
                {item.value} {item.label.toLowerCase()}
              </p>
            ))
          ) : (
            <p className="mt-3 text-slate-500">
              No attention items in your permitted view.
            </p>
          )}
          {dashboard.quickActions.map((action) => (
            <Link
              className="mt-5 inline-block rounded bg-teal-700 px-4 py-2 text-white"
              key={action.href}
              href={action.href}
            >
              {action.label}
            </Link>
          ))}
        </div>
        <div className="rounded-2xl border bg-white p-6">
          <h2 className="text-xl font-semibold">New from WhatsMedi</h2>
          {dashboard.whatsNew.map((item) => (
            <div key={item.id} className="mt-3">
              <h3 className="font-medium">{item.capability}</h3>
              <p className="text-slate-600">{item.providerBenefit}</p>
              <Link
                className="mt-2 inline-block text-teal-800"
                href={item.href}
              >
                Open care coordination →
              </Link>
            </div>
          ))}
          {!dashboard.whatsNew.length && (
            <p className="mt-3 text-slate-500">
              No new capabilities available for your role.
            </p>
          )}
        </div>
      </section>
      {dashboard.valueLedger && (
        <section id="value" className="rounded-2xl border bg-white p-6">
          <div className="flex flex-wrap justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">
                WhatsMedi for Your Practice
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                WhatsMedi Value Ledger™ · Recorded activity and attributable
                messaging
              </p>
            </div>
            <nav aria-label="Activity period" className="flex flex-wrap gap-3 text-sm">
              {exportRows.length > 0 && <a className="font-semibold text-teal-800 underline" download="whatsmedi-activity.csv"
                href={'data:text/csv;charset=utf-8,' + encodeURIComponent(['Period start,Period end,Activity,Count', ...exportRows].join('\r\n'))}>
                Download totals
              </a>}
              {['today', '7d', '30d', 'trial'].map((period) => (
                <Link key={period} href={`/provider?period=${period}`}>
                  {period === 'trial' ? 'Trial' : period}
                </Link>
              ))}
            </nav>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            {Object.entries(dashboard.valueLedger.metrics).map(
              ([key, value]) => (
                <div key={key} className="rounded-xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-600">{labels[key] ?? key}</p>
                  <p className="mt-2 text-2xl font-semibold">{value}</p>
                </div>
              )
            )}
          </div>
          <p className="mt-4 text-sm text-slate-500">
            Staff-recorded appointments and follow-ups are not counted as
            platform-generated or automated. Revenue, time savings and referral
            value have no attributable evidence yet.
          </p>
        </section>
      )}
      <details className="rounded-2xl border bg-white p-5">
        <summary className="cursor-pointer font-medium">
          Additional capabilities
        </summary>
        <p className="mt-3 text-sm text-slate-500">
          Not available in this workspace:{' '}
          {dashboard.unavailable.join(', ') ||
            'No additional configured capabilities'}
          . MedCareGPT Briefing is not active.
        </p>
      </details>
    </>
  );
}
