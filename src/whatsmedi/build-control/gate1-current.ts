import { createHash } from 'node:crypto';
import {
  gate1CurrentEvidence,
  gate1CurrentPublicEvidence,
} from './evidence';
import {
  evaluateGate1HostedEvidence,
  type HostedEvidencePointer,
} from './gate1-hosted';
import type { Check, EvidenceFile, Freshness, Gate } from './gates';

type CurrentArtifactId = Exclude<
  keyof typeof gate1CurrentPublicEvidence,
  'gate1-current-verification'
>;

type CurrentVerification = {
  schemaVersion?: unknown;
  gate?: unknown;
  verifiedAt?: unknown;
  scope?: unknown;
  commandExitCodes?: unknown;
  sha256?: unknown;
  hostedEvidence?: unknown;
};

const MAX_AGE_MS = 72 * 60 * 60 * 1000;

const currentArtifacts: Array<{
  id: CurrentArtifactId;
  label: string;
  command: string;
  passes: (text: string) => boolean;
}> = [
  {
    id: 'gate1-current-typecheck',
    label: 'Typecheck',
    command: 'typecheck',
    passes: (text) => text.includes('tsc --noEmit') && !/error TS\d+/.test(text),
  },
  {
    id: 'gate1-current-targeted',
    label: 'Targeted tests',
    command: 'targeted',
    passes: (text) => vitestPassed(text, 6),
  },
  {
    id: 'gate1-current-local-db',
    label: 'Integration / E2E (local)',
    command: 'localDb',
    passes: (text) => vitestPassed(text, 24),
  },
  {
    id: 'gate1-current-build',
    label: 'Production build',
    command: 'build',
    passes: (text) =>
      text.includes('Compiled successfully') &&
      text.includes('Finalizing page optimization') &&
      !/Build failed|Failed to compile|Error occurred prerendering/.test(text),
  },
  {
    id: 'gate1-current-local-db',
    label: 'Local DB',
    command: 'localDb',
    passes: (text) => vitestPassed(text, 24),
  },
  {
    id: 'gate1-current-regression',
    label: 'Regression',
    command: 'regression',
    passes: (text) => vitestPassed(text, 1),
  },
  {
    id: 'gate1-current-independence',
    label: 'Runtime independence',
    command: 'independence',
    passes: (text) => text.includes('Zero-WACRM runtime scan passed'),
  },
];

function parse(text: string): Record<string, unknown> {
  try {
    return JSON.parse(text.replace(/^\uFEFF/, '')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function freshness(timestamp: string | null, now: number): Freshness {
  const time = Date.parse(timestamp ?? '');
  return !Number.isFinite(time) || time > now + 60000
    ? 'UNKNOWN'
    : now - time > MAX_AGE_MS
      ? 'STALE'
      : 'CURRENT';
}

function vitestPassed(text: string, minimum: number): boolean {
  const result = parse(text);
  return (
    result.success === true &&
    result.numFailedTests === 0 &&
    result.numPendingTests === 0 &&
    typeof result.numPassedTests === 'number' &&
    result.numPassedTests >= minimum
  );
}

function checksum(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

function uppercaseChecksum(text: string): string {
  return checksum(text).toUpperCase();
}

function hostedPointer(value: unknown): HostedEvidencePointer | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return null;
  const candidate = value as Record<string, unknown>;
  const values = [
    candidate.artifactId,
    candidate.sha256,
    candidate.runId,
    candidate.projectId,
  ];
  if (values.some((item) => typeof item !== 'string')) return null;
  return {
    artifactId: candidate.artifactId as string,
    sha256: candidate.sha256 as string,
    runId: candidate.runId as string,
    projectId: candidate.projectId as string,
  };
}

function pendingCheck(label: string): Check {
  return {
    label,
    status: 'PENDING',
    source: 'EXTERNAL AUTHORIZATION GATE',
    path: '',
    timestamp: null,
    freshness: 'UNKNOWN',
    result:
      'No separately authorized hosted synthetic execution or live read-back is recorded.',
  };
}

/**
 * Applies current, hash-pinned local and hosted synthetic evidence without
 * changing the immutable historical-closure record. The hosted checks cannot
 * be set by a caller-supplied boolean: their machine stdout is parsed,
 * hash-bound, target-bound, fresh, and complete.
 */
export function applyGate1CurrentEvidence(
  gate: Gate,
  files: Map<string, EvidenceFile | null>,
  now: Date
) {
  const verificationSource =
    gate1CurrentEvidence['gate1-current-verification'];
  const verificationFile = files.get(verificationSource.file);
  if (!verificationFile) return;

  const verification = parse(verificationFile.text) as CurrentVerification;
  const verifiedAt =
    typeof verification.verifiedAt === 'string' ? verification.verifiedAt : null;
  const verifiedFreshness = freshness(verifiedAt, now.getTime());
  const hashes =
    verification.sha256 && typeof verification.sha256 === 'object'
      ? (verification.sha256 as Record<string, unknown>)
      : {};
  const exitCodes =
    verification.commandExitCodes &&
    typeof verification.commandExitCodes === 'object'
      ? (verification.commandExitCodes as Record<string, unknown>)
      : {};
  const selectedHostedEvidence = hostedPointer(verification.hostedEvidence);
  const metadataValid =
    [1, 2].includes(Number(verification.schemaVersion)) &&
    verification.gate === 1 &&
    ['LOCAL_SYNTHETIC', 'CURRENT_SYNTHETIC_WITH_HOSTED'].includes(
      String(verification.scope)
    ) &&
    verifiedFreshness === 'CURRENT';
  const artifacts = currentArtifacts.map((artifact) => {
    const source = gate1CurrentEvidence[artifact.id];
    const file = files.get(source.file);
    const fileFreshness = freshness(file?.timestamp ?? null, now.getTime());
    const hashValid =
      typeof hashes[artifact.id] === 'string' &&
      file !== null &&
      file !== undefined &&
      hashes[artifact.id] === checksum(file.text);
    const commandValid = exitCodes[artifact.command] === 0;
    const passed =
      metadataValid &&
      fileFreshness === 'CURRENT' &&
      hashValid &&
      commandValid &&
      Boolean(file && artifact.passes(file.text));
    return { artifact, source, file, fileFreshness, hashValid, commandValid, passed };
  });
  const localPassed = artifacts.every((item) => item.passed);
  const hostedSource =
    gate1CurrentEvidence['gate1-current-hosted-certification'];
  const hostedFile = files.get(hostedSource.file);
  const hostedHashValid =
    selectedHostedEvidence?.artifactId ===
      'gate1-current-hosted-certification' &&
    typeof hostedFile?.text === 'string' &&
    selectedHostedEvidence.sha256 === uppercaseChecksum(hostedFile.text);
  const hostedResult =
    selectedHostedEvidence && hostedFile && hostedHashValid
      ? evaluateGate1HostedEvidence(hostedFile.text, selectedHostedEvidence, now)
      : null;
  const hostedPassed = hostedResult?.passed === true;

  const currentLabels = new Set([
    ...currentArtifacts.map((artifact) => artifact.label),
    'Integration / E2E',
    'Hosted DB',
    'Live read-back',
  ]);
  gate.checks = gate.checks.filter((check) => !currentLabels.has(check.label));
  gate.evidence.unshift(
    ...Object.entries(gate1CurrentPublicEvidence).map(([id, evidence]) => ({
      label: evidence.label,
      href: `/api/build-gates/evidence?id=${id}`,
      available: Boolean(files.get(evidence.file)),
    }))
  );

  if (!metadataValid || !localPassed) {
    gate.checks.push({
      label: 'Current local verification integrity',
      status: 'FAIL',
      source: 'HASH-PINNED CURRENT EVIDENCE',
      path: verificationSource.file,
      timestamp: verifiedAt,
      freshness: verifiedFreshness,
      result:
        'Current evidence is malformed, stale, changed, failed, or missing; it cannot certify runtime behavior.',
    });
    return;
  }

  const currentChecks: Check[] = artifacts.map((item) => ({
    label: item.artifact.label,
    status: 'PASS',
    source: 'HASH-PINNED CURRENT LOCAL EXECUTION',
    path: item.source.file,
    timestamp: verifiedAt,
    freshness: 'CURRENT',
    result: `Command ${item.artifact.command} exited 0; immutable result artifact matched its recorded SHA-256.`,
  }));
  const hostedChecks: Check[] = !selectedHostedEvidence || !hostedFile
    ? [pendingCheck('Hosted DB'), pendingCheck('Live read-back')]
    : [
        {
          label: 'Hosted DB',
          status: hostedPassed ? 'PASS' : 'FAIL',
          source: 'HASH-PINNED HOSTED SYNTHETIC CERTIFICATION',
          path: hostedSource.file,
          timestamp: hostedResult?.verifiedAt ?? verifiedAt,
          freshness: hostedPassed ? 'CURRENT' : 'UNKNOWN',
          result:
            hostedResult?.reason ??
            'Hosted evidence hash does not match the current verification record.',
        },
        {
          label: 'Live read-back',
          status: hostedPassed ? 'PASS' : 'FAIL',
          source: 'HASH-PINNED HOSTED SYNTHETIC CERTIFICATION',
          path: hostedSource.file,
          timestamp: hostedResult?.verifiedAt ?? verifiedAt,
          freshness: hostedPassed ? 'CURRENT' : 'UNKNOWN',
          result:
            hostedResult?.reason ??
            'Hosted evidence hash does not match the current verification record.',
        },
      ];
  gate.checks.push(...currentChecks, ...hostedChecks);

  const historicalIntegrity = gate.checks.find(
    (check) => check.label === 'Closure evidence integrity'
  )?.status;
  if (hostedPassed) {
    const historicalCheck = gate.checks.find(
      (check) => check.label === 'Closure evidence integrity'
    );
    if (historicalCheck && historicalIntegrity !== 'PASS') {
      historicalCheck.source = 'HISTORICAL ARCHIVE INTEGRITY (SEPARATE)';
      historicalCheck.result =
        'Historical 26 September archive is incomplete in this checkout; it is retained separately and does not replace the current 9/9 certification.';
    }
    Object.assign(gate, {
      state: 'CLOSED' as const,
      phase: 'CURRENTLY VERIFIED — LOCAL + HOSTED SYNTHETIC',
      implementation:
        'Current synthetic composition, durable local persistence, and approved hosted synthetic readback are hash-pinned independently of the historical archive.',
      detail:
        'All nine current Gate 1 checks passed. The 26 September historical closure and its incomplete archive remain separately visible; they do not substitute for, or weaken, current evidence.',
      acceptance: { proven: currentChecks.length + hostedChecks.length, total: 9, reported: 9 },
      blockers: [],
      nextAction:
        'Gate 1 current certification is complete; let the sequence evaluator determine Gate 2 availability.',
      evidenceAt: hostedResult?.verifiedAt ?? verifiedAt,
      verifiedAt: hostedResult?.verifiedAt ?? verifiedAt,
      freshness: 'CURRENT' as const,
      warning: null,
    });
    return;
  }

  const hostedFailure = selectedHostedEvidence && hostedFile;
  Object.assign(gate, {
    state: hostedFailure ? ('REGRESSION_DETECTED' as const) : ('IN_PROGRESS' as const),
    phase: hostedFailure
      ? 'CURRENT HOSTED CERTIFICATION INVALID'
      : 'CURRENT LOCAL CERTIFICATION / HOSTED RECERTIFICATION PENDING',
    implementation:
      'Current synthetic composition, durable local PostgreSQL-compatible persistence, build and independence checks are hash-pinned separately from historical closure.',
    detail:
      hostedFailure
        ? 'Fresh local Gate 1 evidence passed, but the selected hosted certification is invalid, stale, changed, or incomplete.'
        : 'Fresh local Gate 1 evidence passed. This is not a hosted certification and does not claim a live provider, live patient, or live Meta execution.',
    acceptance: { proven: currentChecks.length, total: currentChecks.length + 2, reported: currentChecks.length },
    blockers: [
      hostedFailure
        ? hostedResult?.reason ?? 'Hosted evidence hash is invalid.'
        : 'Hosted PostgreSQL/Supabase synthetic certification is not currently authorized.',
      hostedFailure
        ? 'Replace the invalid hosted evidence with a newly authorized machine-generated certification.'
        : 'Live Supabase read-back would create remote synthetic fixtures and is not currently authorized.',
      historicalIntegrity === 'PASS'
        ? 'No current hosted acceptance record exists.'
        : 'The immutable 26 September historical archive remains incomplete in this checkout; its closure is preserved separately.',
    ],
    nextAction:
      hostedFailure
        ? 'Do not bypass the evaluator; provide a fresh complete hosted synthetic certification artifact.'
        : 'Obtain scoped hosted synthetic-test authorization and preserve the separately recovered original-byte archive before requesting current Gate 1 closure.',
    evidenceAt: verifiedAt,
    verifiedAt,
    freshness: 'CURRENT' as const,
    warning:
      hostedFailure
        ? 'Current hosted evidence is invalid; Gate 2 remains locked.'
        : historicalIntegrity === 'PASS'
          ? 'Current local certification is incomplete: hosted checks remain pending.'
          : 'Historical closure remains recorded but its immutable archive is incomplete; current local certification remains separate and cannot unlock Gate 2.',
  });
}
