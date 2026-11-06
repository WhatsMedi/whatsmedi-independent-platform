import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  evaluateGate1HostedEvidence,
  type HostedEvidencePointer,
} from './gate1-hosted';

const now = new Date('2026-11-04T12:00:00.000Z');
const pointer: HostedEvidencePointer = {
  artifactId: 'gate1-current-hosted-certification',
  sha256: '8708D37BACF733CE1C58EE29AEDDB062DE6B8BA1F7B29643E34351EAE1FD4FC8',
  runId: 'G5CERT-20261104114446-0551e12e',
  projectId: 'kcwfjvyjpypysxqznqnc',
};
const fixturePath = path.join(
  process.cwd(),
  'docs/gates/gate-1/current-20261104/hosted-gate5-G5CERT-20261104114446-0551e12e.json'
);

type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new Error('Expected fixture object');
  return value as JsonRecord;
}

function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error('Expected fixture array');
  return value;
}

async function fixture(): Promise<JsonRecord> {
  return record(JSON.parse(await readFile(fixturePath, 'utf8')));
}

async function evaluate(
  mutate?: (evidence: JsonRecord) => void,
  at = now,
  expectedPointer = pointer
) {
  const evidence = await fixture();
  mutate?.(evidence);
  return evaluateGate1HostedEvidence(
    JSON.stringify(evidence),
    expectedPointer,
    at
  );
}

describe('Gate 1 hosted synthetic evidence contract', () => {
  it('accepts the hash-bound machine-generated certification result', async () => {
    await expect(evaluate()).resolves.toMatchObject({
      passed: true,
      verifiedAt: '2026-11-04T11:44:46.000Z',
    });
  });

  it('rejects the wrong project ID', async () => {
    await expect(
      evaluate((evidence) => (record(evidence.environment).projectId = 'wrong-project'))
    ).resolves.toMatchObject({ passed: false });
  });

  it('rejects a production/synthetic classification mismatch', async () => {
    await expect(
      evaluate(
        (evidence) =>
          (record(evidence.environment).classification = 'PRODUCTION')
      )
    ).resolves.toMatchObject({ passed: false });
  });

  it('rejects a bad source-artifact hash', async () => {
    await expect(
      evaluate(
        (evidence) => (record(evidence.sourceArtifact).sha256 = '0'.repeat(64))
      )
    ).resolves.toMatchObject({ passed: false });
  });

  it('rejects modified machine certification bytes', async () => {
    await expect(
      evaluate((evidence) => {
        const sourceArtifact = record(evidence.sourceArtifact);
        sourceArtifact.bytesBase64 =
          String(sourceArtifact.bytesBase64).slice(0, -2) + 'AA';
      })
    ).resolves.toMatchObject({ passed: false });
  });

  it('rejects stale hosted evidence', async () => {
    await expect(
      evaluate(undefined, new Date('2026-11-07T11:44:46.001Z'))
    ).resolves.toMatchObject({ passed: false });
  });

  it('rejects an incomplete hosted-run check set', async () => {
    await expect(
      evaluate((evidence) => array(evidence.requiredCheckIds).pop())
    ).resolves.toMatchObject({ passed: false });
  });

  it('rejects a missing security-negative result', async () => {
    await expect(
      evaluate((evidence) =>
        delete record(evidence.securityNegatives).revokedStaffStatus
      )
    ).resolves.toMatchObject({ passed: false });
  });

  it('rejects a missing authoritative readback value', async () => {
    await expect(
      evaluate((evidence) =>
        delete record(evidence.authoritativeReadback).healthEventId
      )
    ).resolves.toMatchObject({ passed: false });
  });

  it('rejects a fake PASS field instead of treating it as evidence', async () => {
    await expect(
      evaluate((evidence) => {
        evidence.fakeGate1Pass = true;
        delete evidence.authoritativeReadback;
      })
    ).resolves.toMatchObject({ passed: false });
  });

  it('rejects incompatible replayed/duplicate evidence bindings', async () => {
    const replayedPointer = {
      ...pointer,
      runId: 'G5CERT-20261104114446-0551e12e-replay',
    };
    await expect(
      evaluate((evidence) => {
        record(evidence.certification).runId =
          'G5CERT-20261104114446-0551e12e-replay';
      }, now, replayedPointer)
    ).resolves.toMatchObject({ passed: false });
  });
});
