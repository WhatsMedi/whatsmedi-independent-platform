import { it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { applyGate4Closure } from './gate4-closure';
import { gate4ClosureEvidence as sources } from './evidence';
import { getBuildGates, type EvidenceFile } from './gates';

async function fixture() {
  const gate = (
    await getBuildGates(undefined, new Date('2026-09-27T12:00:00Z'))
  )[3];
  const files = new Map<string, EvidenceFile | null>();
  const testLogs: Record<string, string> = {
    'gate4-regression': 'Tests 1369 passed (1369)',
    'gate4-focused': 'Tests 15 passed (15)',
    'gate4-typecheck': 'tsc --noEmit',
    'gate4-build': 'Compiled successfully\nFinalizing page optimization',
  };
  for (const [id, source] of Object.entries(sources)) {
    if (id === 'gate4-certificate') continue;
    files.set(source.file, {
      text: testLogs[id] ?? (await readFile(source.file, 'utf8')),
      timestamp: '2026-10-03T12:00:00Z',
    });
  }
  const seal = () => {
    const sha256 = Object.fromEntries(
      Object.entries(sources)
        .filter(([id]) => id !== 'gate4-certificate')
        .map(([id, s]) => [
          id,
          createHash('sha256').update(files.get(s.file)!.text).digest('hex'),
        ])
    );
    files.set(sources['gate4-certificate'].file, {
      timestamp: '2026-10-03T12:00:00Z',
      text: JSON.stringify({
        gate: 4,
        status: 'CLOSED',
        verifiedAt: '2026-10-03T12:00:00Z',
        closedOn: '2026-10-03',
        baselinePreserved: true,
        regressionPassed: 1369,
        regressionExit: 0,
        targetedExit: 0,
        typecheckExit: 0,
        buildExit: 0,
        sha256,
      }),
    });
  };
  seal();
  return { gate, files, seal };
}
it('requires the composed persisted contract, independent read-back, integrity and sealed verification', async () => {
  const { gate, files } = await fixture();
  applyGate4Closure(gate, files, new Date('2026-10-03T12:01:00Z'));
  expect(gate.state).toBe('CLOSED');
});
it('rejects changed or missing proof even when progress claims closure', async () => {
  const { gate, files } = await fixture();
  files.delete(sources['gate4-composed'].file);
  applyGate4Closure(gate, files, new Date('2026-10-03T12:01:00Z'));
  expect(gate.state).not.toBe('CLOSED');
  expect(gate.warning).toContain('missing');
});
it('rejects an internally sealed false-success or unsafe-recursion claim', async () => {
  const { gate, files, seal } = await fixture();
  const evidence = files.get(sources['gate4-composed'].file)!;
  const data = JSON.parse(evidence.text);
  data.reevaluation.automaticExecution = true;
  files.set(sources['gate4-composed'].file, {
    ...evidence,
    text: JSON.stringify(data),
  });
  seal();
  applyGate4Closure(gate, files, new Date('2026-10-03T12:01:00Z'));
  expect(gate.state).not.toBe('CLOSED');
});
