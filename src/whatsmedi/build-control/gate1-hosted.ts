import { createHash } from 'node:crypto';

export const GATE1_HOSTED_MAX_AGE_MS = 72 * 60 * 60 * 1000;

const expectedProjectId = 'kcwfjvyjpypysxqznqnc';
const expectedMigrations = [
  {
    id: '20261104113343',
    sourcePath:
      'supabase/migrations/20261104113000_whatsmedi_provider_experience_context_recovery.sql',
    sha256:
      '945506623E23EEA5586CCFD329AB5E1A3CBB9ED33BFA371F2A54F53B2C138F0A',
  },
  {
    id: '20261103180000',
    sourcePath: 'supabase/migrations/20261103180000_whatsmedi_gate5_recovery.sql',
    sha256:
      '463E49C78E75673ABE67187C129CD6C12EE810146D27276C6339EA4D0E0DA6D8',
  },
] as const;

const requiredCheckIds = [
  'signed_webhook_intake',
  'durable_provider_request',
  'authenticated_provider_inbox',
  'provider_authorization_negatives',
  'provider_decision_idempotency',
  'consent_revocation',
  'authoritative_readback',
  'audit_lineage',
  'tenant_isolation',
  'fixture_retirement',
] as const;

type UnknownRecord = Record<string, unknown>;

export type HostedEvidencePointer = {
  artifactId: string;
  sha256: string;
  runId: string;
  projectId: string;
};

export type HostedEvidenceResult = {
  passed: boolean;
  reason: string;
  verifiedAt: string | null;
};

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function string(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function number(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function sha256(bytes: Uint8Array | string): string {
  return createHash('sha256').update(bytes).digest('hex').toUpperCase();
}

function isUuid(value: unknown): boolean {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value
    )
  );
}

function exactKeys(record: UnknownRecord, allowed: readonly string[]): boolean {
  return Object.keys(record).every((key) => allowed.includes(key));
}

function result(reason: string, verifiedAt: string | null = null): HostedEvidenceResult {
  return { passed: false, reason, verifiedAt };
}

function parsesJson(bytes: Uint8Array): UnknownRecord | null {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(bytes).toString('utf8'));
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function sameStrings(
  value: unknown,
  expected: readonly string[],
  exact = true
): boolean {
  return (
    Array.isArray(value) &&
    value.every((item) => typeof item === 'string') &&
    (exact ? value.length === expected.length : value.length >= expected.length) &&
    expected.every((item) => value.includes(item))
  );
}

function statusIs(record: UnknownRecord, key: string, expected: number): boolean {
  return number(record[key]) === expected;
}

/**
 * Validate a selected, machine-generated Gate 5 stdout record for use as the
 * two existing Gate 1 hosted checks. The result is derived exclusively from
 * immutable bytes and fixed Gate 1 acceptance constraints; `outcome: PASS`
 * alone is deliberately never sufficient.
 */
export function evaluateGate1HostedEvidence(
  text: string,
  pointer: HostedEvidencePointer,
  now: Date
): HostedEvidenceResult {
  let envelope: unknown;
  try {
    envelope = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return result('Hosted evidence is not valid JSON.');
  }
  if (!isRecord(envelope)) return result('Hosted evidence must be an object.');
  if (
    !exactKeys(envelope, [
      'schemaVersion',
      'evidenceType',
      'environment',
      'certification',
      'migrations',
      'requiredCheckIds',
      'authoritativeReadback',
      'securityNegatives',
      'sourceArtifact',
      'provenance',
      'expiresAt',
    ])
  )
    return result('Hosted evidence contains an unsupported field.');
  if (
    envelope.schemaVersion !== 1 ||
    envelope.evidenceType !== 'GATE1_HOSTED_SYNTHETIC_CERTIFICATION'
  )
    return result('Hosted evidence schema is not supported.');

  const environment = envelope.environment;
  if (
    !isRecord(environment) ||
    !exactKeys(environment, ['identifier', 'projectId', 'classification']) ||
    environment.identifier !== 'supabase-isolated-synthetic' ||
    environment.projectId !== expectedProjectId ||
    environment.projectId !== pointer.projectId ||
    environment.classification !== 'NON_PRODUCTION_SYNTHETIC'
  )
    return result('Hosted evidence target is not the approved synthetic project.');

  const certification = envelope.certification;
  if (
    !isRecord(certification) ||
    !exactKeys(certification, ['runId', 'executedAt', 'producer', 'outcome']) ||
    certification.runId !== pointer.runId ||
    certification.outcome !== 'PASS'
  )
    return result('Hosted certification run identity or outcome is invalid.');
  const executedAt = string(certification.executedAt);
  const executedAtMs = Date.parse(executedAt ?? '');
  if (!Number.isFinite(executedAtMs) || executedAtMs > now.getTime() + 60_000)
    return result('Hosted certification execution time is invalid.');
  const producer = certification.producer;
  if (
    !isRecord(producer) ||
    !exactKeys(producer, ['id', 'version']) ||
    producer.id !== 'gate5-hosted-certification/stdout-v1' ||
    producer.version !== 1
  )
    return result('Hosted evidence producer is not recognized.');

  const expiresAt = string(envelope.expiresAt);
  const expiresAtMs = Date.parse(expiresAt ?? '');
  if (
    !Number.isFinite(expiresAtMs) ||
    expiresAtMs !== executedAtMs + GATE1_HOSTED_MAX_AGE_MS ||
    now.getTime() > expiresAtMs
  )
    return result('Hosted evidence is stale or has an invalid expiry.', executedAt);

  if (!sameStrings(envelope.requiredCheckIds, requiredCheckIds))
    return result('Hosted evidence does not declare the complete required check set.');

  const migrations = envelope.migrations;
  if (!Array.isArray(migrations) || migrations.length !== expectedMigrations.length)
    return result('Hosted evidence migration set is incomplete.');
  for (const expected of expectedMigrations) {
    const matches = migrations.filter(
      (migration) =>
        isRecord(migration) &&
        exactKeys(migration, ['id', 'sourcePath', 'sha256']) &&
        migration.id === expected.id &&
        migration.sourcePath === expected.sourcePath &&
        migration.sha256 === expected.sha256
    );
    if (matches.length !== 1)
      return result('Hosted evidence migration IDs or hashes do not match the approved sources.');
  }

  const sourceArtifact = envelope.sourceArtifact;
  if (
    !isRecord(sourceArtifact) ||
    !exactKeys(sourceArtifact, ['encoding', 'sha256', 'bytesBase64']) ||
    sourceArtifact.encoding !== 'base64' ||
    sourceArtifact.sha256 !== '78DF65655C2E7321034D916A667CB165A003F47107CC086489F4EC7A8142CCFE'
  )
    return result('Hosted source artifact provenance is invalid.');
  const bytesBase64 = string(sourceArtifact.bytesBase64);
  if (!bytesBase64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(bytesBase64))
    return result('Hosted source artifact encoding is invalid.');
  const bytes = Buffer.from(bytesBase64, 'base64');
  if (bytes.toString('base64') !== bytesBase64 || sha256(bytes) !== sourceArtifact.sha256)
    return result('Hosted source artifact hash does not match its immutable bytes.');
  const raw = parsesJson(bytes);
  if (!raw) return result('Hosted source artifact is not a JSON certification result.');

  const webhook = raw.webhook;
  const http = raw.http;
  const durable = raw.durable;
  const retiredUsers = raw.retiredSyntheticAuthUserIds;
  if (!isRecord(webhook) || !isRecord(http) || !isRecord(durable))
    return result('Hosted source artifact is incomplete.');
  if (
    raw.runTag !== certification.runId ||
    raw.target !== environment.projectId ||
    !Array.isArray(webhook.concurrentStatuses) ||
    webhook.concurrentStatuses.length !== 3 ||
    webhook.concurrentStatuses.some((status) => status !== 200) ||
    statusIs(webhook, 'replayStatus', 200) === false ||
    statusIs(webhook, 'durableProviderRequestCount', 1) === false
  )
    return result('Hosted signed-intake or durable-request proof is incomplete.');

  const requiredHttpStatuses: Record<string, number> = {
    unauthenticatedProviderStatus: 401,
    invalidSessionStatus: 401,
    providerInboxStatus: 200,
    sameAccountNonProviderStatus: 403,
    wrongProviderStatus: 403,
    forgedProviderStatus: 400,
    forgedAccountStatus: 403,
    revokedStaffStatus: 403,
    acceptedDecisionStatus: 200,
    duplicateDecisionStatus: 200,
    revokedConsentStatus: 200,
  };
  if (
    !Object.entries(requiredHttpStatuses).every(([key, expected]) =>
      statusIs(http, key, expected)
    )
  )
    return result('Hosted security-negative or provider-decision results are incomplete.');

  if (
    !isUuid(durable.executionId) ||
    durable.executionId !== durable.providerRequestId ||
    !isUuid(durable.healthEventId) ||
    durable.decisionCommandKey !== `${certification.runId}-accept` ||
    !sameStrings(durable.auditActions, [
      'healthcare.action.claimed',
      'healthcare.action.finished',
    ]) ||
    statusIs(durable, 'foreignProviderRequestCount', 0) === false
  )
    return result('Hosted authoritative request, audit, or tenant readback is incomplete.');
  if (
    !Array.isArray(retiredUsers) ||
    retiredUsers.length !== 5 ||
    retiredUsers.some((user) => !isUuid(user)) ||
    new Set(retiredUsers).size !== retiredUsers.length
  )
    return result('Hosted synthetic-fixture retirement is incomplete.');

  const authoritativeReadback = envelope.authoritativeReadback;
  if (
    !isRecord(authoritativeReadback) ||
    !exactKeys(authoritativeReadback, [
      'providerRequestCount',
      'executionId',
      'providerRequestId',
      'healthEventId',
      'decisionCommandKey',
      'auditActions',
      'foreignProviderRequestCount',
      'retiredSyntheticAuthUserCount',
    ]) ||
    authoritativeReadback.providerRequestCount !== webhook.durableProviderRequestCount ||
    authoritativeReadback.executionId !== durable.executionId ||
    authoritativeReadback.providerRequestId !== durable.providerRequestId ||
    authoritativeReadback.healthEventId !== durable.healthEventId ||
    authoritativeReadback.decisionCommandKey !== durable.decisionCommandKey ||
    !sameStrings(authoritativeReadback.auditActions, durable.auditActions as string[]) ||
    authoritativeReadback.foreignProviderRequestCount !==
      durable.foreignProviderRequestCount ||
    authoritativeReadback.retiredSyntheticAuthUserCount !== retiredUsers.length
  )
    return result('Hosted authoritative readback does not match the raw certification result.');

  const securityNegatives = envelope.securityNegatives;
  if (!isRecord(securityNegatives) || !exactKeys(securityNegatives, Object.keys(requiredHttpStatuses)))
    return result('Hosted evidence does not contain the required security-negative results.');
  if (
    !Object.entries(requiredHttpStatuses).every(
      ([key, expected]) =>
        securityNegatives[key] === expected && securityNegatives[key] === http[key]
    )
  )
    return result('Hosted security-negative results do not match the raw certification result.');

  const provenance = envelope.provenance;
  if (
    !isRecord(provenance) ||
    !exactKeys(provenance, ['kind', 'capturedAt']) ||
    provenance.kind !== 'LOCAL_AUTHENTICATED_CERTIFICATION_STDOUT' ||
    !Number.isFinite(Date.parse(string(provenance.capturedAt) ?? '')) ||
    Date.parse(string(provenance.capturedAt) ?? '') < executedAtMs ||
    Date.parse(string(provenance.capturedAt) ?? '') > now.getTime() + 60_000
  )
    return result('Hosted evidence provenance is incomplete.');

  return {
    passed: true,
    reason:
      'Machine-generated hosted synthetic certification, security negatives, and authoritative readback are hash-pinned and current.',
    verifiedAt: executedAt,
  };
}
