'use client';

import { useEffect, useMemo, useState, useRef } from 'react';
import type { Gate } from '@/whatsmedi/build-control/gates';
import { GateOverview } from './gate-overview';

type Status =
  | 'VERIFIED'
  | 'FAILED'
  | 'CONFIGURED'
  | 'UNVERIFIED'
  | 'NOT_CONFIGURED'
  | 'CHANGED'
  | 'UNKNOWN';

type Asset = {
  group: string;
  name: string;
  status: Status;
  detail: string;
  dependency?: string;
};

type Health = {
  checkedAt: string;
  assets: Asset[];
  summary: {
    total: number;
    verified: number;
    failed: number;
    configured: number;
    changed: number;
    unverified: number;
    notConfigured: number;
  };
  firstBlocker: Asset | null;
};

const statusMeta: Record<Status, { icon: string; label: string; cls: string }> =
  {
    VERIFIED: {
      icon: '🟢',
      label: 'WORKING',
      cls: 'border-emerald-500/30 bg-emerald-500/[0.06] text-emerald-300',
    },
    FAILED: {
      icon: '🔴',
      label: 'BROKEN',
      cls: 'border-red-500/30 bg-red-500/[0.06] text-red-300',
    },
    CONFIGURED: {
      icon: '🟡',
      label: 'SET UP',
      cls: 'border-yellow-500/30 bg-yellow-500/[0.06] text-yellow-300',
    },
    UNVERIFIED: {
      icon: '🟡',
      label: 'NOT PROVEN',
      cls: 'border-yellow-500/30 bg-yellow-500/[0.06] text-yellow-300',
    },
    NOT_CONFIGURED: {
      icon: '⚪',
      label: 'NOT SET UP',
      cls: 'border-gray-500/20 bg-white/[0.02] text-gray-400',
    },
    CHANGED: {
      icon: '🔵',
      label: 'CHANGED',
      cls: 'border-cyan-500/30 bg-cyan-500/[0.06] text-cyan-300',
    },
    UNKNOWN: {
      icon: '⚪',
      label: 'UNKNOWN',
      cls: 'border-gray-500/20 bg-white/[0.02] text-gray-400',
    },
  };

function StatusBadge({ status }: { status: Status }) {
  const m = statusMeta[status];

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold ${m.cls}`}
    >
      {m.icon} {m.label}
    </span>
  );
}

function findAssets(assets: Asset[], names: string[]) {
  return assets.filter((a) => names.includes(a.name));
}

function questionState(
  assets: Asset[],
  names: string[]
): {
  status: Status;
  explanation: string;
} {
  const found = findAssets(assets, names);

  if (!found.length) {
    return {
      status: 'UNKNOWN',
      explanation: 'No evidence available yet.',
    };
  }

  if (found.some((a) => a.status === 'FAILED')) {
    return {
      status: 'FAILED',
      explanation: 'At least one required component is failing.',
    };
  }

  if (found.every((a) => a.status === 'VERIFIED')) {
    return {
      status: 'VERIFIED',
      explanation: 'The required checks have passed.',
    };
  }

  if (found.some((a) => a.status === 'UNVERIFIED')) {
    return {
      status: 'UNVERIFIED',
      explanation: 'The system exists, but this capability is not yet proven.',
    };
  }

  if (found.some((a) => a.status === 'CONFIGURED')) {
    return {
      status: 'CONFIGURED',
      explanation:
        'Configuration exists, but configuration is not proof of operation.',
    };
  }

  return {
    status: 'UNKNOWN',
    explanation: 'Current state needs verification.',
  };
}

export default function BuildControlPage() {
  const [data, setData] = useState<Health | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [gates, setGates] = useState<Gate[] | null>(null);
  const [gateError, setGateError] = useState('');
  const refreshing = useRef(false);

  async function refresh() {
    if (refreshing.current) return;
    refreshing.current = true;
    setLoading(true);
    setError('');
    const gateCheck = fetch('/api/build-gates', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(`Gate evidence returned HTTP ${response.status}`);
        setGates((await response.json()).gates);
        setGateError('');
      })
      .catch(() => {
        setGates(null);
        setGateError('Gate evidence could not be refreshed.');
      });

    try {
      const response = await fetch('/api/asset-health', {
        cache: 'no-store',
      });

      if (!response.ok) {
        throw new Error(`Health check returned HTTP ${response.status}`);
      }

      setData(await response.json());
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Health service is unavailable.');
    } finally {
      await gateCheck;
      setLoading(false);
      refreshing.current = false;
    }
  }

  useEffect(() => {
    refresh();

    const timer = setInterval(refresh, 15000);

    return () => clearInterval(timer);
  }, []);

  const questions = useMemo(() => {
    if (!data) return [];

    return [
      {
        number: '01',
        title: 'Is WhatsMedi alive?',
        plain: 'Can the application itself be reached?',
        assets: ['Next.js'],
      },
      {
        number: '02',
        title: 'Is the data connected?',
        plain: 'Can WhatsMedi reach its Supabase data layer?',
        assets: ['Supabase endpoint'],
      },
      {
        number: '03',
        title: 'Can people reach the product?',
        plain: 'Are the main user-facing screens responding?',
        assets: ['CRM Dashboard', 'CRM Progress', 'Build Control'],
      },
      {
        number: '04',
        title: 'Are external services ready?',
        plain: 'AI, WhatsApp, payments and GitHub configuration.',
        assets: [
          'OpenAI configuration',
          'WhatsApp configuration',
          'Razorpay configuration',
          'GitHub',
        ],
      },
      {
        number: '05',
        title: 'Is CRM actually working?',
        plain: 'Has the real healthcare journey been proven end-to-end?',
        assets: [
          'Contacts',
          'Person / Identity',
          'Patient / Family',
          'Conversation',
          'Pipeline',
          'CRM Action',
          'Appointment / Service',
          'Follow-up',
          'Outcome',
          'Continuous patient journey',
        ],
      },
    ].map((q) => ({
      ...q,
      result: questionState(data.assets, q.assets),
    }));
  }, [data]);

  const attention = useMemo(() => {
    if (!data) return [];

    return data.assets.filter(
      (a) =>
        a.status === 'FAILED' ||
        a.status === 'UNVERIFIED' ||
        a.status === 'CHANGED'
    );
  }, [data]);

  const grouped = useMemo(() => {
    if (!data) return [];

    const groups = [
      'APPLICATION',
      'DATA',
      'SOURCE',
      'INTEGRATIONS',
      'QUALITY',
      'CRM',
    ];

    return groups.map((group) => ({
      group,
      assets: data.assets.filter((a) => a.group === group),
    }));
  }, [data]);

  return (
    <main className="min-h-screen bg-[#07080b] text-white">
      {/* ================================================= */}
      {/* TOP COCKPIT */}
      {/* ================================================= */}

      <header className="border-b border-white/10 bg-[#07080b]/97">
        <div className="mx-auto max-w-[1500px] px-4 py-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[9px] font-bold tracking-[0.25em] text-purple-400 uppercase">
                WHATSMEDI CONTROL ROOM
              </div>

              <h1 className="text-xl font-bold">
                WhatsMedi Build Control Room
              </h1>

              <p className="text-[10px] text-gray-500">
                Eight gates • verified closure evidence • live system health
              </p>
            </div>

            <button
              onClick={refresh}
              disabled={loading}
              className="rounded-lg border border-purple-500/30 bg-purple-500/10 px-4 py-2 text-[11px] font-bold text-purple-200 hover:bg-purple-500/20 disabled:opacity-50"
            >
              {loading ? 'CHECKING...' : 'CHECK NOW'}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] space-y-5 px-4 py-5">
        <GateOverview gates={gates} error={gateError} />

        <h2 className="text-lg font-bold">Live system health</h2>
        {data && (
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.04] px-3 py-2">
              <div className="text-[8px] text-gray-500 uppercase">Working</div>
              <div className="text-lg font-bold text-emerald-300">
                {data.summary.verified}
              </div>
            </div>

            <div className="rounded-lg border border-red-500/20 bg-red-500/[0.04] px-3 py-2">
              <div className="text-[8px] text-gray-500 uppercase">Broken</div>
              <div className="text-lg font-bold text-red-300">
                {data.summary.failed}
              </div>
            </div>

            <div className="rounded-lg border border-yellow-500/20 bg-yellow-500/[0.04] px-3 py-2">
              <div className="text-[8px] text-gray-500 uppercase">
                Not proven
              </div>
              <div className="text-lg font-bold text-yellow-300">
                {data.summary.unverified}
              </div>
            </div>

            <div className="rounded-lg border border-blue-500/20 bg-blue-500/[0.04] px-3 py-2">
              <div className="text-[8px] text-gray-500 uppercase">Set up</div>
              <div className="text-lg font-bold text-blue-300">
                {data.summary.configured}
              </div>
            </div>

            <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/[0.04] px-3 py-2">
              <div className="text-[8px] text-gray-500 uppercase">Changed</div>
              <div className="text-lg font-bold text-cyan-300">
                {data.summary.changed}
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2">
              <div className="text-[8px] text-gray-500 uppercase">
                Total tracked
              </div>
              <div className="text-lg font-bold">{data.summary.total}</div>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/[0.06] p-4">
            <div className="font-bold text-red-300">
              🔴 CONTROL ROOM CANNOT CHECK THE SYSTEM
            </div>
            <div className="mt-1 text-xs text-gray-400">{error}</div>
          </div>
        )}

        {!data && !error && (
          <div className="rounded-xl border border-white/10 bg-[#101217] p-6 text-sm text-gray-400">
            Checking WhatsMedi...
          </div>
        )}

        {data && (
          <>
            {/* ============================================= */}
            {/* ATTENTION */}
            {/* ============================================= */}

            <section className="rounded-2xl border border-orange-500/20 bg-orange-500/[0.035] p-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[9px] font-bold tracking-[0.2em] text-orange-300 uppercase">
                    ATTENTION
                  </div>

                  <h2 className="mt-1 text-lg font-bold">
                    What could go unnoticed?
                  </h2>
                </div>

                <div className="rounded-full border border-orange-500/20 px-3 py-1 text-xs font-bold text-orange-300">
                  {attention.length} items
                </div>
              </div>

              {attention.length === 0 ? (
                <div className="mt-4 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-4 text-sm text-emerald-300">
                  🟢 Nothing currently requires attention from the available
                  checks.
                </div>
              ) : (
                <div className="mt-4 grid gap-2 md:grid-cols-2 lg:grid-cols-3">
                  {attention.map((asset) => (
                    <div
                      key={`${asset.group}-${asset.name}`}
                      className="rounded-xl border border-white/10 bg-black/20 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-sm font-semibold">
                          {asset.name}
                        </div>

                        <StatusBadge status={asset.status} />
                      </div>

                      <div className="mt-2 text-[11px] leading-5 text-gray-400">
                        {asset.detail}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* ============================================= */}
            {/* FIVE SIMPLE QUESTIONS */}
            {/* ============================================= */}

            <section>
              <div className="mb-3">
                <div className="text-[9px] font-bold tracking-[0.2em] text-purple-400 uppercase">
                  THE SYSTEM IN PLAIN ENGLISH
                </div>

                <h2 className="mt-1 text-lg font-bold">
                  Five questions you should never have to guess
                </h2>
              </div>

              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
                {questions.map((q) => {
                  const m = statusMeta[q.result.status];

                  return (
                    <div
                      key={q.number}
                      className={`rounded-2xl border p-4 ${m.cls}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-bold opacity-50">
                          {q.number}
                        </span>

                        <StatusBadge status={q.result.status} />
                      </div>

                      <h3 className="mt-4 text-sm font-bold">{q.title}</h3>

                      <p className="mt-2 min-h-[38px] text-[11px] leading-5 text-gray-400">
                        {q.plain}
                      </p>

                      <div className="mt-3 border-t border-white/10 pt-3 text-[10px] leading-4 text-gray-500">
                        {q.result.explanation}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* ============================================= */}
            {/* NOT YET PROVEN */}
            {/* ============================================= */}

            <section className="rounded-2xl border border-yellow-500/20 bg-yellow-500/[0.025] p-5">
              <div>
                <div className="text-[9px] font-bold tracking-[0.2em] text-yellow-300 uppercase">
                  MOST IMPORTANT
                </div>

                <h2 className="mt-1 text-lg font-bold">
                  What is NOT yet proven?
                </h2>

                <p className="mt-1 text-[11px] text-gray-500">
                  These are not necessarily broken. They simply do not yet have
                  enough evidence to call them working.
                </p>
              </div>

              <div className="mt-4 grid gap-2 md:grid-cols-2 lg:grid-cols-3">
                {data.assets
                  .filter((a) => a.status === 'UNVERIFIED')
                  .map((asset) => (
                    <div
                      key={`${asset.group}-${asset.name}`}
                      className="rounded-xl border border-yellow-500/15 bg-black/20 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-sm font-semibold">
                          {asset.name}
                        </div>

                        <span className="text-[10px] text-yellow-300">
                          🟡 NOT PROVEN
                        </span>
                      </div>

                      <div className="mt-2 text-[11px] leading-5 text-gray-400">
                        {asset.detail}
                      </div>
                    </div>
                  ))}
              </div>
            </section>

            {/* ============================================= */}
            {/* ALL ASSETS */}
            {/* ============================================= */}

            <section>
              <div className="mb-3">
                <div className="text-[9px] font-bold tracking-[0.2em] text-gray-500 uppercase">
                  COMPLETE SYSTEM MAP
                </div>

                <h2 className="mt-1 text-lg font-bold">Every tracked asset</h2>

                <p className="mt-1 text-[11px] text-gray-500">
                  Nothing is hidden inside expandable menus.
                </p>
              </div>

              <div className="space-y-4">
                {grouped.map(({ group, assets }) => (
                  <section
                    key={group}
                    className="overflow-hidden rounded-2xl border border-white/10 bg-[#101217]"
                  >
                    <div className="border-b border-white/10 bg-white/[0.02] px-4 py-3">
                      <div className="flex items-center justify-between">
                        <div className="text-sm font-bold">{group}</div>

                        <div className="text-[10px] text-gray-500">
                          {assets.length} tracked
                        </div>
                      </div>
                    </div>

                    <div className="divide-y divide-white/5">
                      {assets.map((asset) => (
                        <div
                          key={`${asset.group}-${asset.name}`}
                          className="grid gap-2 px-4 py-3 md:grid-cols-[220px_130px_1fr]"
                        >
                          <div className="text-xs font-semibold">
                            {asset.name}
                          </div>

                          <div>
                            <StatusBadge status={asset.status} />
                          </div>

                          <div className="text-[11px] leading-5 text-gray-500">
                            {asset.detail}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </section>

            {/* ============================================= */}
            {/* LEGEND */}
            {/* ============================================= */}

            <section className="rounded-2xl border border-white/10 bg-[#101217] p-5">
              <div className="text-[9px] font-bold tracking-[0.2em] text-gray-500 uppercase">
                HOW TO READ THIS SCREEN
              </div>

              <div className="mt-4 grid gap-2 md:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-emerald-500/20 p-3">
                  <div className="font-bold text-emerald-300">🟢 WORKING</div>
                  <div className="mt-1 text-[10px] text-gray-500">
                    A check produced positive evidence.
                  </div>
                </div>

                <div className="rounded-xl border border-red-500/20 p-3">
                  <div className="font-bold text-red-300">🔴 BROKEN</div>
                  <div className="mt-1 text-[10px] text-gray-500">
                    A check actually failed.
                  </div>
                </div>

                <div className="rounded-xl border border-yellow-500/20 p-3">
                  <div className="font-bold text-yellow-300">🟡 NOT PROVEN</div>
                  <div className="mt-1 text-[10px] text-gray-500">
                    It exists, but we have not demonstrated it end-to-end.
                  </div>
                </div>

                <div className="rounded-xl border border-blue-500/20 p-3">
                  <div className="font-bold text-blue-300">🔵 CHANGED</div>
                  <div className="mt-1 text-[10px] text-gray-500">
                    Something changed and deserves awareness.
                  </div>
                </div>
              </div>
            </section>

            <div className="pb-8 text-center text-[10px] text-gray-600">
              Last checked: {new Date(data.checkedAt).toLocaleString()} •
              Auto-check every 15 seconds
            </div>
          </>
        )}
      </div>
    </main>
  );
}
