import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { gate1CurrentEvidence } from './evidence';
import { getBuildGates, readEvidenceFile, type Reader } from './gates';

const now = new Date('2026-11-04T12:00:00.000Z');
const timestamp = now.toISOString();

function currentReader(options: { corruptHash?: boolean; future?: boolean } = {}): Reader {
  const artifacts: Record<string, string> = {
    'gate1-current-typecheck': 'tsc --noEmit\n',
    'gate1-current-targeted': JSON.stringify({
      success: true,
      numPassedTests: 6,
      numFailedTests: 0,
      numPendingTests: 0,
    }),
    'gate1-current-local-db': JSON.stringify({
      success: true,
      numPassedTests: 24,
      numFailedTests: 0,
      numPendingTests: 0,
    }),
    'gate1-current-build':
      'Compiled successfully\nFinalizing page optimization\n',
    'gate1-current-regression': JSON.stringify({
      success: true,
      numPassedTests: 147,
      numFailedTests: 0,
      numPendingTests: 0,
    }),
    'gate1-current-independence': 'Zero-WACRM runtime scan passed\n',
  };
  const sha256 = Object.fromEntries(
    Object.entries(artifacts).map(([id, text]) => [
      id,
      createHash('sha256').update(text).digest('hex'),
    ])
  );
  if (options.corruptHash) sha256['gate1-current-build'] = '0'.repeat(64);
  const verification = JSON.stringify({
    schemaVersion: 1,
    gate: 1,
    verifiedAt: options.future ? '2099-01-01T00:00:00.000Z' : timestamp,
    scope: 'LOCAL_SYNTHETIC',
    commandExitCodes: {
      typecheck: 0,
      targeted: 0,
      localDb: 0,
      build: 0,
      regression: 0,
      independence: 0,
    },
    sha256,
  });
  return async (file) => {
    for (const [id, evidence] of Object.entries(gate1CurrentEvidence)) {
      if (file !== evidence.file) continue;
      return {
        text:
          id === 'gate1-current-verification'
            ? verification
            : artifacts[id] ?? '',
        timestamp,
      };
    }
    throw new Error('not part of current Gate 1 fixture');
  };
}

async function currentHostedReader(
  options: { corruptHostedHash?: boolean } = {}
): Promise<Reader> {
  const base = currentReader();
  const hostedSource =
    gate1CurrentEvidence['gate1-current-hosted-certification'];
  const hostedText = await readFile(
    path.join(process.cwd(), hostedSource.file),
    'utf8'
  );
  const verificationSource =
    gate1CurrentEvidence['gate1-current-verification'];
  const verification = JSON.parse(
    (await base(verificationSource.file)).text
  ) as Record<string, unknown>;
  verification.schemaVersion = 2;
  verification.scope = 'CURRENT_SYNTHETIC_WITH_HOSTED';
  verification.hostedEvidence = {
    artifactId: 'gate1-current-hosted-certification',
    sha256: options.corruptHostedHash
      ? '0'.repeat(64)
      : createHash('sha256').update(hostedText).digest('hex').toUpperCase(),
    runId: 'G5CERT-20261104114446-0551e12e',
    projectId: 'kcwfjvyjpypysxqznqnc',
  };
  return async (file) => {
    if (file === hostedSource.file)
      return { text: hostedText, timestamp };
    if (file === verificationSource.file)
      return { text: JSON.stringify(verification), timestamp };
    return base(file);
  };
}

describe('Gate 1 current local evidence', () => {
  it('separates hash-pinned fresh local proof from historical archive integrity and keeps Gate 2 locked', async () => {
    const gates = await getBuildGates(currentReader(), now);
    const gate = gates[0];

    expect(gate).toMatchObject({
      state: 'IN_PROGRESS',
      closureState: 'CLOSED',
      closedOn: '2026-09-26',
      phase: 'CURRENT LOCAL CERTIFICATION / HOSTED RECERTIFICATION PENDING',
      freshness: 'CURRENT',
    });
    expect(gate.checks.find((check) => check.label === 'Typecheck')).toMatchObject({
      status: 'PASS',
      freshness: 'CURRENT',
    });
    expect(gate.checks.find((check) => check.label === 'Local DB')).toMatchObject({
      status: 'PASS',
    });
    expect(gate.checks.find((check) => check.label === 'Hosted DB')).toMatchObject({
      status: 'PENDING',
    });
    expect(gate.checks.find((check) => check.label === 'Live read-back')).toMatchObject({
      status: 'PENDING',
    });
    expect(gates[1].locked).toBe(true);
  });

  it.each([{ corruptHash: true }, { future: true }])(
    'does not accept changed or future current evidence',
    async (options) => {
      const gate = (await getBuildGates(currentReader(options), now))[0];
      expect(gate.state).toBe('REGRESSION_DETECTED');
      expect(
        gate.checks.find(
          (check) => check.label === 'Current local verification integrity'
        )
      ).toMatchObject({ status: 'FAIL' });
    }
  );

  it('closes the current 9/9 certification and lets the evaluator unlock Gate 2', async () => {
    const gates = await getBuildGates(await currentHostedReader(), now);
    const gate = gates[0];

    expect(gate).toMatchObject({
      state: 'CLOSED',
      closureState: 'CLOSED',
      warning: null,
      acceptance: { proven: 9, total: 9, reported: 9 },
      phase: 'CURRENTLY VERIFIED — LOCAL + HOSTED SYNTHETIC',
    });
    expect(gate.checks.find((check) => check.label === 'Hosted DB')).toMatchObject({
      status: 'PASS',
      source: 'HASH-PINNED HOSTED SYNTHETIC CERTIFICATION',
    });
    expect(
      gate.checks.find((check) => check.label === 'Live read-back')
    ).toMatchObject({ status: 'PASS' });
    expect(gates[1].locked).toBe(false);
  });

  it('rejects a hosted artifact whose verification pin is changed', async () => {
    const gate = (
      await getBuildGates(await currentHostedReader({ corruptHostedHash: true }), now)
    )[0];

    expect(gate).toMatchObject({ state: 'REGRESSION_DETECTED' });
    expect(gate.checks.find((check) => check.label === 'Hosted DB')).toMatchObject({
      status: 'FAIL',
    });
    expect(gate.checks.find((check) => check.label === 'Live read-back')).toMatchObject({
      status: 'FAIL',
    });
  });

  it('rejects an incomplete historical bundle even when the checked-in hosted artifact reports success', async () => {
    const gates = await getBuildGates(
      readEvidenceFile,
      new Date('2026-11-04T13:00:00.000Z')
    );

    // Five original logs are recovered by their unchanged hashes. The build
    // log is still unavailable, so a successful hosted record cannot certify
    // this incomplete historical package. Never replace its verification pin.
    expect(gates[0]).toMatchObject({
      state: 'REGRESSION_DETECTED',
      closureState: 'CLOSED',
      acceptance: null,
    });
    expect(gates[0].warning).toContain('integrity is UNKNOWN or changed');
    expect(gates[1].locked).toBe(true);
  });
});
