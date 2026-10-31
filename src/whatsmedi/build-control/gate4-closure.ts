import { createHash } from 'node:crypto';
import { gate4ClosureEvidence as sources } from './evidence';
import type { Gate, EvidenceFile } from './gates';

/** A progress claim cannot close Gate 4: require complete sealed executable evidence. */
export function applyGate4Closure(
  gate: Gate,
  files: Map<string, EvidenceFile | null>,
  now: Date
) {
  const file = (id: keyof typeof sources) => files.get(sources[id].file);
  const json = (id: keyof typeof sources) => {
    try {
      return JSON.parse((file(id)?.text ?? 'null').replace(/^\uFEFF/, ''));
    } catch {
      return null;
    }
  };
  const cert = json('gate4-certificate');
  if (!cert) return;
  const time = Date.parse(cert.verifiedAt);
  if (Number.isFinite(time) && time > now.getTime() + 60000) return;
  const ids = (Object.keys(sources) as (keyof typeof sources)[]).filter(
    (id) => id !== 'gate4-certificate'
  );
  const sealed = ids.every(
    (id) =>
      file(id) &&
      cert.sha256?.[id] ===
        createHash('sha256').update(file(id)!.text).digest('hex')
  );
  const composed = json('gate4-composed'),
    cleanup = json('gate4-cleanup'),
    atomic = json('gate4-atomicity')?.verification;
  const attempt = json('gate4-new-checks'),
    final = json('gate4-readback-checks');
  const candidate = composed?.outcome?.candidate;
  const executionId = composed?.outcome?.executionId;
  const regression = file('gate4-regression')?.text ?? '',
    focused = file('gate4-focused')?.text ?? '';
  const typecheck = file('gate4-typecheck')?.text ?? '',
    build = file('gate4-build')?.text ?? '';
  const count = /Tests\s+(\d+) passed \((\d+)\)/.exec(regression);
  const target = /Tests\s+(\d+) passed \((\d+)\)/.exec(focused);
  const accepted =
    sealed &&
    cert.gate === 4 &&
    cert.status === 'CLOSED' &&
    Number.isFinite(time) &&
    composed?.status === 'PASS' &&
    composed.independentAuthenticatedSession === true &&
    composed.unauthorizedIndependentReadDenied === true &&
    composed.noRecursiveExecution === true &&
    composed.deterministic === true &&
    candidate?.executionAuthorized === false &&
    candidate.proposedAction.actionId === 'appointment.create' &&
    candidate.requirements.currentConsent === true &&
    candidate.requirements.explicitConfirmation === true &&
    candidate.requirements.policy.requiresConsent === true &&
    candidate.requirements.policy.requiresConfirmation === true &&
    composed.outcome.status === 'completed' &&
    composed.authoritativeAppointment?.id === executionId &&
    composed.authoritativeAppointment.bookingState === 'pending' &&
    composed.authoritativeTask?.id === executionId &&
    composed.authoritativeFollowUp?.id === executionId &&
    composed.authoritativeEvent?.eventId === executionId &&
    composed.authoritativeEvent.personId === candidate.sourceContext.personId &&
    composed.authoritativeEvent.accountId ===
      candidate.sourceContext.accountId &&
    composed.authoritativeEvent.metadata.status === 'completed' &&
    composed.authoritativeEvent.metadata.providerStatus === 'pending' &&
    composed.reevaluation?.sourceOutcome.executionId === executionId &&
    composed.reevaluation.decision === 'coordinate_pending_request' &&
    composed.reevaluation.automaticExecution === false &&
    composed.reevaluation.executionAuthorized === false &&
    attempt?.checks?.length === 13 &&
    attempt.priorChecksPreserved === 59 &&
    final?.status === 'PASS' &&
    final.checks?.length === 2 &&
    final.checks.includes(
      'failed Next outcome re-evaluates to human review without false success'
    ) &&
    atomic?.status === 'PASS' &&
    atomic.remaining === 0 &&
    atomic.failed_finalizer_atomic === true &&
    atomic.fabricated_success_denied === true &&
    cleanup?.status === 'PASS' &&
    cleanup.actors?.length === 2 &&
    cleanup.actors.every(
      (a: {
        banned: boolean;
        run_owned: boolean;
        role: string;
        sessions: number;
        refresh_tokens: number;
      }) =>
        a.banned &&
        a.run_owned &&
        a.role === 'viewer' &&
        a.sessions === 0 &&
        a.refresh_tokens === 0
    ) &&
    cleanup.disposableMessagesRemaining === 0 &&
    cleanup.disposableConfigRemaining === 0 &&
    cleanup.activeConsents === 0 &&
    cleanup.activeServices === 0 &&
    cleanup.activeProviders === 0 &&
    cleanup.initialHistoryPreserved === true &&
    cleanup.immutableExecutionsUnchanged === true &&
    cleanup.immutableEventsUnchanged === true &&
    cleanup.retainedDifferences?.length === 0 &&
    cleanup.unrelatedTables === 77 &&
    cleanup.unrelatedDifferences?.length === 0 &&
    cleanup.schemaDifferences?.length === 0 &&
    cleanup.historyUnchanged === true &&
    cleanup.migrationCount === 1 &&
    cert.baselinePreserved === true &&
    count &&
    count[1] === count[2] &&
    Number(count[1]) === cert.regressionPassed &&
    target &&
    target[1] === target[2] &&
    Number(target[1]) >= 15 &&
    !/Tests[^\r\n]*[1-9]\d* (failed|skipped)/.test(regression + focused) &&
    cert.regressionExit === 0 &&
    cert.targetedExit === 0 &&
    cert.typecheckExit === 0 &&
    cert.buildExit === 0 &&
    typecheck.includes('tsc --noEmit') &&
    !/error TS\d+/.test(typecheck) &&
    build.includes('Compiled successfully') &&
    build.includes('Finalizing page optimization') &&
    !/Build failed|Failed to compile|Error occurred prerendering/.test(build);
  gate.evidence.unshift(
    ...Object.entries(sources).map(([id, e]) => ({
      label: e.label,
      href: `/api/build-gates/evidence?id=${id}`,
      available: Boolean(files.get(e.file)),
    }))
  );
  if (!accepted) {
    gate.warning =
      'Gate 4 closure evidence is missing, changed or contradictory.';
    gate.blockers = [gate.warning];
    return;
  }
  Object.assign(gate, {
    state: 'CLOSED',
    closureState: 'CLOSED',
    closedOn: cert.closedOn,
    phase: 'COMPOSED CONTRACT CERTIFIED',
    warning: null,
    blockers: [],
    acceptance: { proven: 10, total: 10, reported: 10 },
    detail:
      'Health Context → interpretation → Next → governed agent execution → CRM persistence → independent read-back → longitudinal operational outcome → Next re-evaluation certified. CONTROLLED-SYNTHETIC; no real healthcare fulfilment.',
    implementation:
      'Existing action executor and CRM/Health OS persistence, with a distinct read-only Next decision capability.',
    nextAction:
      'Preserve closure evidence. Gate 5 remains NOT STARTED and requires separate authorization.',
    verifiedAt: cert.verifiedAt,
    evidenceAt: cert.verifiedAt,
    freshness:
      now.getTime() - time <= 72 * 60 * 60 * 1000 ? 'CURRENT' : 'STALE',
  });
  gate.checks = ids.map((id) => ({
    label: sources[id].label,
    status: gate.freshness === 'CURRENT' ? 'PASS' : 'UNKNOWN',
    source: 'HASH-VERIFIED EXECUTABLE CERTIFICATION',
    path: sources[id].file,
    timestamp: cert.verifiedAt,
    freshness: gate.freshness,
    result:
      gate.freshness === 'CURRENT'
        ? 'Recorded proof verified; refresh does not rerun certification'
        : 'Historical closure intact; current verification stale',
  }));
}
