import { it, expect } from 'vitest';
import { getBuildGates, readEvidenceFile, summarizeGates } from './gates';

it('keeps Gates 5 and 6 locked until their current predecessor evidence is certified', async () => {
  const gates = await getBuildGates();
  expect(summarizeGates(gates).recordedClosed).toBe(2);
  expect(gates[0]).toMatchObject({
    state: 'IN_PROGRESS',
    closureState: 'CLOSED',
    phase: 'CURRENT LOCAL CERTIFICATION / HOSTED RECERTIFICATION PENDING',
  });
  expect(gates[4]).toMatchObject({
    state: 'NOT_STARTED',
    closureState: 'OPEN',
    locked: true,
  });
  expect(gates[5]).toMatchObject({
    state: 'NOT_STARTED',
    closureState: 'OPEN',
    locked: true,
  });
  expect(gates.slice(6).every((g) => g.state === 'NOT_STARTED' && g.locked)).toBe(true);
});

it('does not start Gate 6 without Gate 5 technical certification', async () => {
  const gates = await getBuildGates(async (path) => {
    const evidence = await readEvidenceFile(path);
    if (path !== 'docs/gates/gate-5/PROGRESS.json') return evidence;
    const progress = JSON.parse(evidence.text);
    delete progress.technicalCertification;
    return { ...evidence, text: JSON.stringify(progress) };
  });
  expect(gates[4].closureState).toBe('OPEN');
  expect(gates[5]).toMatchObject({ state: 'NOT_STARTED', locked: true });
});
