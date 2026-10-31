import { createHash } from 'node:crypto';
import { gate3ClosureEvidence as sources } from './evidence';
import type { Gate, EvidenceFile } from './gates';

/** Recorded closure requires the whole verified bundle, never report text alone. */
export function applyGate3Closure(
  gate: Gate,
  files: Map<string, EvidenceFile | null>,
  now: Date
) {
  const file = (id: keyof typeof sources) => files.get(sources[id].file);
  const json = (id: keyof typeof sources) => {
    try {
      return JSON.parse(file(id)?.text ?? 'null');
    } catch {
      return null;
    }
  };
  const certificate = json('gate3-certificate');
  if (!certificate) return;
  const proofIds = Object.keys(sources).filter(
    (id) => id !== 'gate3-certificate'
  ) as (keyof typeof sources)[];
  const complete = proofIds.every((id) => {
    const content = file(id);
    return (
      content &&
      certificate.sha256?.[id] ===
        createHash('sha256').update(content.text).digest('hex')
    );
  });
  const hosted = json('gate3-hosted-final'),
    history = json('gate3-history-final'),
    migration = json('gate3-migration-final');
  const cleanup = json('gate3-cleanup-final'),
    security = json('gate3-security-final')?.verification;
  const tests = file('gate3-tests-final')?.text ?? '',
    typecheck = file('gate3-typecheck-final')?.text ?? '',
    build = file('gate3-build-final')?.text ?? '';
  const count = /Tests\s+(\d+) passed \((\d+)\)/.exec(tests);
  const verifiedTime = Date.parse(certificate.verifiedAt);
  const passed =
    complete &&
    certificate.status === 'CLOSED' &&
    certificate.gate === 3 &&
    Number.isFinite(verifiedTime) &&
    verifiedTime <= now.getTime() + 60000 &&
    hosted?.status === 'PASS' &&
    hosted.mandatoryChecksPassed === true &&
    history?.status === 'PASS' &&
    history.version === '20260927090000' &&
    history.reexecuted === false &&
    migration?.verified === true &&
    cleanup?.allPlannedDeletionsAbsent === true &&
    cleanup.allRetainedKeysPresent === true &&
    cleanup.unrelatedDifferences?.length === 0 &&
    security?.actors?.length === 2 &&
    security.actors.every(
      (a: {
        banned: boolean;
        run_owned: boolean;
        role: string;
        sessions: number;
        usable_refresh_tokens: number;
      }) =>
        a.banned &&
        a.run_owned &&
        a.role === 'viewer' &&
        a.sessions === 0 &&
        a.usable_refresh_tokens === 0
    ) &&
    security.active_consents === 0 &&
    security.active_providers === 0 &&
    security.active_services === 0 &&
    security.helper_execute === false &&
    security.trigger_execute === false &&
    security.record_execute === true &&
    security.snapshot_execute === true &&
    count &&
    count[1] === count[2] &&
    Number(count[1]) === certificate.regressionPassed &&
    !/Tests[^\r\n]*[1-9]\d* (failed|skipped)/.test(tests) &&
    certificate.typecheckExit === 0 &&
    typecheck.includes('tsc --noEmit') &&
    !/error TS\d+/.test(typecheck) &&
    certificate.buildExit === 0 &&
    build.includes('Compiled successfully') &&
    build.includes('Finalizing page optimization') &&
    !/Build failed|Failed to compile|Error occurred prerendering/.test(build);
  gate.evidence.unshift(
    ...Object.entries(sources).map(([id, s]) => ({
      label: s.label,
      href: `/api/build-gates/evidence?id=${id}`,
      available: Boolean(files.get(s.file)),
    }))
  );
  if (!passed) {
    gate.warning =
      'Gate 3 closure bundle missing, contradictory or changed; closure is not accepted.';
    gate.blockers = [gate.warning];
    return;
  }
  gate.state = 'CLOSED';
  gate.closureState = 'CLOSED';
  gate.closedOn = certificate.closedOn;
  gate.phase = 'HOSTED CERTIFICATION CLOSED';
  gate.warning = null;
  gate.blockers = [];
  // Preserve the historical pre-live 13/26 baseline beside current acceptance.
  gate.acceptance = { proven: 26, total: 26, reported: 13 };
  gate.detail =
    'Hosted canonical Health OS certification, independent-session replay/contention, isolation, consent, atomicity and cleanup passed. Synthetic certification; no real delivery or clinical validation claimed.';
  gate.implementation =
    'Gate 3 operational scope proven. Gate 1 and Gate 2 limitations remain unchanged.';
  gate.nextAction = 'Preserve closure evidence. Gate 4 remains NOT AUTHORIZED.';
  gate.verifiedAt = certificate.verifiedAt;
  gate.evidenceAt = certificate.verifiedAt;
  gate.freshness =
    now.getTime() - verifiedTime <= 72 * 60 * 60 * 1000 ? 'CURRENT' : 'STALE';
  gate.checks = proofIds.map((id) => ({
    label: sources[id].label,
    status: gate.freshness === 'CURRENT' ? 'PASS' : 'UNKNOWN',
    source: 'HASH-VERIFIED RECORDED CERTIFICATION',
    path: sources[id].file,
    timestamp: certificate.verifiedAt,
    freshness: gate.freshness,
    result:
      gate.freshness === 'CURRENT'
        ? 'Verified recorded proof; refresh does not rerun certification'
        : 'Historical closure intact; current verification stale',
  }));
}
