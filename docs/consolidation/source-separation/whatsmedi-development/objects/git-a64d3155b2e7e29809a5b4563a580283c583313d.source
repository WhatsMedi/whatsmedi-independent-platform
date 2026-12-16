import { it, expect } from 'vitest';
import { getBuildGates, readEvidenceFile, summarizeGates } from './gates';

it('preserves Gate 5 pilot status and closes Gate 6 only from hosted reviewed evidence', async () => {
  const gates = await getBuildGates();
  expect(summarizeGates(gates)).toMatchObject({
    closed: 5,
    inProgress: 1,
    notStarted: 2,
  });
  expect(gates.slice(0, 4).map((g) => g.closureState)).toEqual([
    'CLOSED',
    'CLOSED',
    'CLOSED',
    'CLOSED',
  ]);
  expect(gates[4]).toMatchObject({
    state: 'IN_PROGRESS',
    closureState: 'OPEN',
    phase: 'TECHNICALLY CERTIFIED — REAL-WORLD PILOT PENDING',
    locked: false,
  });
  expect(gates[4].blockers).toEqual(
    expect.arrayContaining([
      'G5.9 Genuine Healthcare Supply',
      'G5.10 Genuine Healthcare Fulfilment',
      'Actual consultation',
    ])
  );
  expect(gates[5]).toMatchObject({
    state: 'CLOSED',
    closureState: 'CLOSED',
    phase: 'SECURITY + PRIVACY + SAFETY + AUDIT — VERIFIED',
    locked: false,
    acceptance: { proven: 12, total: 12, reported: 12 },
  });
  expect(gates[5].evidence).toEqual(expect.arrayContaining([
    expect.objectContaining({ label: 'Gate 6 hosted Supabase boundary certification', available: true }),
  ]));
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
