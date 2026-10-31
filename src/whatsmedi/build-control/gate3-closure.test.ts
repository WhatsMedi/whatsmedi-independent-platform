import { it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { applyGate3Closure } from './gate3-closure';
import { gate3ClosureEvidence as sources } from './evidence';
import { getBuildGates, enforceSequence, type EvidenceFile } from './gates';
const now = new Date('2026-09-27T12:00:00Z');
async function fixture() {
  const gate = (
    await getBuildGates(async () => {
      throw Error('No evidence');
    }, now)
  )[2];
  const files = new Map<string, EvidenceFile | null>();
  const put = (id: keyof typeof sources, value: unknown) =>
    files.set(sources[id].file, {
      text: typeof value === 'string' ? value : JSON.stringify(value),
      timestamp: now.toISOString(),
    });
  put('gate3-closure', 'Synthetic unit fixture closure report');
  put('gate3-hosted-final', { status: 'PASS', mandatoryChecksPassed: true });
  put('gate3-history-final', {
    status: 'PASS',
    version: '20260927090000',
    reexecuted: false,
  });
  put('gate3-migration-final', { verified: true });
  put('gate3-cleanup-final', {
    allPlannedDeletionsAbsent: true,
    allRetainedKeysPresent: true,
    unrelatedDifferences: [],
  });
  put('gate3-security-final', {
    verification: {
      actors: [0, 1].map(() => ({
        banned: true,
        run_owned: true,
        role: 'viewer',
        sessions: 0,
        usable_refresh_tokens: 0,
      })),
      active_consents: 0,
      active_services: 0,
      active_providers: 0,
      helper_execute: false,
      trigger_execute: false,
      record_execute: true,
      snapshot_execute: true,
    },
  });
  put('gate3-tests-final', 'Tests 126 passed (126)');
  put('gate3-typecheck-final', 'tsc --noEmit');
  put(
    'gate3-build-final',
    'Compiled successfully\nFinalizing page optimization'
  );
  const seal = () =>
    put('gate3-certificate', {
      gate: 3,
      status: 'CLOSED',
      closedOn: '2026-09-27',
      verifiedAt: now.toISOString(),
      regressionPassed: 126,
      typecheckExit: 0,
      buildExit: 0,
      sha256: Object.fromEntries(
        Object.entries(sources)
          .filter(([id]) => id !== 'gate3-certificate')
          .map(([id, s]) => [
            id,
            createHash('sha256').update(files.get(s.file)!.text).digest('hex'),
          ])
      ),
    });
  seal();
  return { gate, files, put, seal };
}
it('accepts only the complete hash-verified closure bundle', async () => {
  const f = await fixture();
  applyGate3Closure(f.gate, f.files, now);
  expect(f.gate).toMatchObject({
    state: 'CLOSED',
    closureState: 'CLOSED',
    acceptance: { proven: 26, total: 26, reported: 13 },
  });
});
it('refuses changed or missing closure proof', async () => {
  const f = await fixture();
  f.files.delete(sources['gate3-cleanup-final'].file);
  applyGate3Closure(f.gate, f.files, now);
  expect(f.gate.closureState).toBe('OPEN');
  expect(f.gate.warning).toBeTruthy();
});
it('refuses a signed bundle containing live synthetic sessions', async () => {
  const f = await fixture();
  const security = JSON.parse(
    f.files.get(sources['gate3-security-final'].file)!.text
  );
  security.verification.actors[0].sessions = 1;
  f.put('gate3-security-final', security);
  f.seal();
  applyGate3Closure(f.gate, f.files, now);
  expect(f.gate.closureState).toBe('OPEN');
});
it('preserves historical closure while stale checks become UNKNOWN', async () => {
  const f = await fixture();
  applyGate3Closure(f.gate, f.files, new Date('2026-10-04T12:00:00Z'));
  expect(f.gate.closureState).toBe('CLOSED');
  expect(f.gate.checks.every((c) => c.status === 'UNKNOWN')).toBe(true);
});
it('keeps Gate 4 locked even after three verified closures', async () => {
  const gates = await getBuildGates(async () => {
    throw Error('No evidence');
  }, now);
  gates.slice(0, 3).forEach((g) => {
    g.closureState = 'CLOSED';
    g.warning = null;
  });
  expect(enforceSequence(gates)[3]).toMatchObject({
    state: 'NOT_STARTED',
    locked: true,
  });
});
