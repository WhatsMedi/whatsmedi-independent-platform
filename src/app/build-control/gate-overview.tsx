import type { Gate } from '@/whatsmedi/build-control/gates';
import {
  hasCurrentClosureEvidence,
  summarizeGates,
} from '@/whatsmedi/build-control/gate-summary';

export function GateOverview({
  gates,
  error,
}: {
  gates: Gate[] | null;
  error: string;
}) {
  const summary = gates ? summarizeGates(gates) : null;
  const current = summary?.current;
  return (
    <section
      aria-labelledby="gate-heading"
      className="rounded-2xl border border-purple-500/30 bg-[#101217] p-5 sm:p-6"
    >
      <p className="text-xs font-bold tracking-widest text-purple-300">
        BUILD SOURCE OF TRUTH
      </p>
      <h2 id="gate-heading" className="mt-2 text-2xl font-bold">
        The universal 8-gate model
      </h2>
      <p className="mt-2 text-sm text-gray-400">
        All eight gates apply to every healthcare provider category. A workflow
        result covers only the provider category and journey tested.
        Repository evidence is evaluated on the server. Refresh reads evidence;
        it does not run tests or certify live systems.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-red-300">
          {error} Evidence UNKNOWN until refreshed.
        </p>
      )}
      {!gates && !error && <p>Loading evidence…</p>}
      {gates && summary && (
        <>
          <p className="mt-4 text-lg font-bold">
            Recorded closures: {summary.recordedClosed} / 8 · Current closure
            evidence: {error ? 'UNKNOWN' : `${summary.verifiedClosed} / 8`} ·{' '}
            {summary.inProgress} IN PROGRESS · {summary.notStarted} NOT STARTED
          </p>
          <p className="mt-2 text-purple-200">
            SEQUENCE GATE:{' '}
            {current
              ? `GATE ${current.number} — ${current.number === 3 ? 'HEALTH OS' : current.title}`
              : 'ALL CLOSURES RECORDED'}
          </p>
          <p className="text-purple-200">
            SEQUENCE PHASE: {current?.phase ?? 'ALL CLOSURES RECORDED'}
          </p>
          <p className="mt-2 text-xs text-gray-400">
            Repository refreshed: <time>{gates[0].checkedAt}</time> · CURRENT
            means evidence within 72 hours, not live E2E. Historical closure
            does not expire.
          </p>
          {!error && summary.firstRecordedClosureNeedingReview !== null && (
            <p className="mt-2 text-amber-200">
              Review recorded closure for Gate{' '}
              {summary.firstRecordedClosureNeedingReview}.
            </p>
          )}
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {gates.map((gate) => (
              <article
                key={gate.number}
                className="rounded-xl border border-white/10 bg-black/20 p-4"
              >
                <h3 className="font-bold">Gate {gate.number}</h3>
                <p className="mt-2 font-semibold">{gate.title}</p>
                <details className="mt-2 text-xs text-gray-300">
                  <summary className="cursor-pointer">
                    {gate.programme.title}
                  </summary>
                  <p className="mt-1">{gate.programme.acceptanceScope}</p>
                  <p className="mt-1">
                    Applies to: {gate.programme.appliesTo}
                  </p>
                </details>
                <p
                  className={
                    !error && hasCurrentClosureEvidence(gate)
                      ? 'mt-2 text-emerald-300'
                      : 'mt-2 text-amber-200'
                  }
                >
                  STATUS: {gate.state.replaceAll('_', ' ')}
                </p>
                <p className="text-xs">
                  Recorded closure: {gate.closureState}{' '}
                  {gate.locked ? '· LOCKED' : ''}
                </p>
                <p className="mt-2 text-xs text-gray-400">
                  Workflow attribution:{' '}
                  {gate.workflowAttribution.testedProviderCategory ??
                    'Shared platform evidence — no provider-category workflow verified'}
                </p>
                {gate.closedOn && (
                  <p className="mt-2 text-xs text-emerald-300">
                    Closed <time>{gate.closedOn}</time> · Asia/Calcutta
                  </p>
                )}
                {gate.warning && (
                  <p role="alert" className="mt-2 text-red-300">
                    {gate.warning}
                  </p>
                )}
                <p className="mt-3 text-xs text-gray-400">
                  Evidence freshness: {gate.freshness}
                </p>
                <p className="mt-3 text-xs leading-5">
                  Implementation: {gate.implementation}
                </p>
                <p className="mt-3 text-sm font-semibold">
                  Recorded acceptance checklist:{' '}
                  {gate.acceptance
                    ? `${gate.acceptance.proven} / ${gate.acceptance.total} (${Math.round((gate.acceptance.proven / gate.acceptance.total) * 100)}%)`
                    : 'UNKNOWN — no current checklist denominator certified'}
                </p>
                {gate.acceptance && (
                  <p className="text-xs text-amber-200">
                    Recorded baseline: {gate.acceptance.reported} /{' '}
                    {gate.acceptance.total} (50%). Audit-qualified count above;
                    this is not software implementation percentage.
                  </p>
                )}
                <p className="mt-2 text-xs leading-5 text-gray-400">
                  {gate.detail}
                </p>
                <dl className="mt-3 space-y-2 text-xs">
                  {gate.checks.map((check) => (
                    <div
                      key={check.label}
                      className="flex justify-between gap-2"
                    >
                      <dt>{check.label}</dt>
                      <dd
                        className={
                          check.status === 'PASS'
                            ? 'text-emerald-300'
                            : check.status === 'FAIL'
                              ? 'text-red-300'
                              : 'text-amber-200'
                        }
                      >
                        {check.status}
                        {check.freshness === 'STALE' ? ' · STALE' : ''}
                      </dd>
                    </div>
                  ))}
                </dl>
                {gate.blockers.length > 0 && (
                  <div className="mt-3 text-xs text-amber-200">
                    <p className="font-bold">Current blockers</p>
                    <ul className="ml-4 list-disc space-y-1">
                      {gate.blockers.map((b) => (
                        <li key={b}>{b}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="mt-4 text-xs font-bold text-purple-200">
                  NEXT: {gate.nextAction}
                </p>
                <details className="mt-4 border-t border-white/10 pt-3">
                  <summary className="cursor-pointer text-xs text-purple-300">
                    Evidence & evaluator details — Gate {gate.number}
                  </summary>
                  <p className="mt-2 text-xs">
                    Evidence timestamp: {gate.evidenceAt ?? 'UNKNOWN'}
                    <br />
                    Last verification: {gate.verifiedAt ?? 'UNKNOWN'}
                    <br />
                    Evaluator: {gate.state}; closure {gate.closureState}
                  </p>
                  <ul className="mt-3 space-y-2 text-xs">
                    {gate.evidence.map((e) => (
                      <li key={e.href}>
                        {e.available ? (
                          <a
                            className="text-purple-200 underline"
                            href={e.href}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {e.label}
                          </a>
                        ) : (
                          `${e.label}: UNKNOWN — unavailable`
                        )}
                      </li>
                    ))}
                  </ul>
                  {gate.checks.map((c) => (
                    <p
                      key={c.label}
                      className="mt-3 text-xs break-words text-gray-400"
                    >
                      {c.label}: {c.status} · {c.source}
                      <br />
                      {c.path || 'No source registered'}
                      <br />
                      {c.timestamp ?? 'UNKNOWN timestamp'} · {c.freshness}
                      <br />
                      {c.result}
                    </p>
                  ))}
                </details>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
