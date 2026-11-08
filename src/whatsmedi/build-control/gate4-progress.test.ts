import { it, expect } from 'vitest';
import { getBuildGates, readEvidenceFile, summarizeGates } from './gates';
import { gate4Evidence } from './evidence';

it('keeps Gate 4 locked when predecessor current certification is incomplete', async () => {
  const gates = await getBuildGates(
    async (path) =>
      path === gate4Evidence['gate4-progress'].file
        ? readEvidenceFile(
            'docs/gates/gate-4/reconciliation-20261003/inherited-PROGRESS.json'
          )
        : readEvidenceFile(path),
    new Date('2026-11-04T14:00:00+05:30')
  );
  expect(summarizeGates(gates).recordedClosed).toBe(2);
  expect(gates[0]).toMatchObject({ state: 'REGRESSION_DETECTED' });
  expect(gates[0].warning).toContain('integrity is UNKNOWN or changed');
  expect(gates[3]).toMatchObject({
    state: 'REGRESSION_DETECTED',
    closureState: 'OPEN',
    locked: true,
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
