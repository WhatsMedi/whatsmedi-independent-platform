import { it, expect } from 'vitest';
import { getBuildGates, readEvidenceFile, summarizeGates } from './gates';
import { gate4Evidence } from './evidence';

it('reports authorized Gate 4 work without claiming hosted closure or authorizing Gate 5', async () => {
  const gates = await getBuildGates(
    async (path) =>
      path === gate4Evidence['gate4-progress'].file
        ? readEvidenceFile(
            'docs/gates/gate-4/reconciliation-20261003/inherited-PROGRESS.json'
          )
        : readEvidenceFile(path),
    new Date('2026-09-27T12:00:00Z')
  );
  expect(summarizeGates(gates)).toMatchObject({
    closed: 3,
    inProgress: 1,
    notStarted: 4,
  });
  expect(gates[3]).toMatchObject({
    state: 'IN_PROGRESS',
    closureState: 'OPEN',
  });
  expect(gates[4]).toMatchObject({ state: 'NOT_STARTED', locked: true });
});

it('cannot close Gate 4 from an arbitrary progress-file claim', async () => {
  const gates = await getBuildGates(
    async (path) =>
      path === gate4Evidence['gate4-progress'].file
        ? {
            text: JSON.stringify({
              state: 'CLOSED',
              hostedCertified: true,
              authorization: 'LOCAL_AND_READ_ONLY_HOSTED',
            }),
            timestamp: new Date().toISOString(),
          }
        : readEvidenceFile(path),
    new Date('2026-09-27T12:00:00Z')
  );
  expect(gates[3].state).not.toBe('CLOSED');
  expect(gates[3].closureState).toBe('OPEN');
});
