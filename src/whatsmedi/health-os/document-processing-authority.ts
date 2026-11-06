import type { AccountAuthorization } from '../operations/account-authorization';
import { isAccountAuthorization } from '../operations/account-authorization';
import type { HealthVaultSourceLocator } from './document-vault';
import { HealthVaultError } from './document-vault';

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sha256 = /^[a-f0-9]{64}$/;
const authority = /^[a-z][a-z0-9_-]{2,119}$/;

export type HealthVaultScanExecutionState =
  | 'UPLOADED'
  | 'QUARANTINED'
  | 'SCANNING'
  | 'SAFE'
  | 'REJECTED';

export type HealthVaultExtractionExecutionState =
  | 'PENDING'
  | 'RUNNING'
  | 'COMPLETED'
  | 'FAILED'
  | 'SUPERSEDED';

export type HealthVaultProcessingOperation =
  | 'scan.quarantine'
  | 'scan.start'
  | 'scan.callback'
  | 'extraction.begin'
  | 'extraction.start'
  | 'extraction.complete'
  | 'extraction.fail'
  | 'extraction.retry';

export interface HealthVaultProcessingResult {
  scanExecutionId?: string;
  executionId?: string;
  state: HealthVaultScanExecutionState | HealthVaultExtractionExecutionState;
  attemptNumber?: number;
  replayed: boolean;
}

export interface HealthVaultExecutionCitation {
  pageNumber: number;
  /** Page-relative coordinate metadata, never OCR/source text. */
  sourceLocator: HealthVaultSourceLocator;
}

export interface HealthVaultProcessingSnapshot {
  scan: {
    id: string;
    state: HealthVaultScanExecutionState;
    adapterName: string | null;
    adapterVersion: string | null;
    createdAt: string;
    updatedAt: string;
    terminalAt: string | null;
  } | null;
  extractions: {
    id: string;
    state: HealthVaultExtractionExecutionState;
    extractorName: string;
    extractorVersion: string;
    attemptNumber: number;
    supersedesExecutionId: string | null;
    extractionId: string | null;
    createdAt: string;
    updatedAt: string;
    completedAt: string | null;
  }[];
  citations: {
    executionId: string;
    pageNumber: number;
    sourceLocator: HealthVaultSourceLocator;
  }[];
}

/**
 * Narrow, content-free proof for a later evidence-context builder. A base
 * `scanStatus: clean` is deliberately insufficient: it must also correlate to
 * a durable SAFE scanner lifecycle and a completed, cited extraction run.
 */
export interface HealthVaultProcessingEvidence {
  scanExecutionId: string;
  extractionExecutionId: string;
  extractionId: string;
  citations: {
    pageNumber: number;
    sourceLocator: HealthVaultSourceLocator;
  }[];
}

export interface HealthVaultProcessingEvidenceReader {
  requireEvidenceForExtraction(
    authorization: AccountAuthorization,
    input: {
      documentId: string;
      versionId: string;
      extractionId: string;
    }
  ): Promise<HealthVaultProcessingEvidence>;
}

/**
 * Server-side repository boundary for the forward-only processing lifecycle.
 * Account, actor, person ownership, consent, and approved authority are
 * revalidated by the database on every operation.
 */
export interface HealthVaultProcessingRepository {
  apply(
    actor: AccountAuthorization,
    commandKey: string,
    operation: HealthVaultProcessingOperation,
    payload: Record<string, unknown>
  ): Promise<HealthVaultProcessingResult>;
  read(
    actor: AccountAuthorization,
    documentId: string,
    versionId: string
  ): Promise<HealthVaultProcessingSnapshot>;
}

function fail(message: string): never {
  throw new HealthVaultError(message, '22023');
}

function trustedActor(value: AccountAuthorization) {
  if (!isAccountAuthorization(value))
    throw new HealthVaultError('Application authorization required', '42501');
  return value;
}

function requireUuid(value: unknown, label: string) {
  if (typeof value !== 'string' || !uuid.test(value)) fail(`Malformed ${label}`);
  return value;
}

function requireKey(value: unknown) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 200)
    fail('Valid idempotency key required');
  return value;
}

function requireAuthority(value: unknown, label: string) {
  if (typeof value !== 'string' || !authority.test(value))
    fail(`Approved ${label} authority required`);
  return value;
}

function requireOpaqueName(value: unknown, label: string) {
  if (typeof value !== 'string' || !authority.test(value))
    fail(`Opaque ${label} identifier required`);
  return value;
}

function requireVersion(value: unknown, label: string) {
  if (typeof value !== 'string' || !value.trim() || value.length > 120)
    fail(`Opaque ${label} version required`);
  return value.trim();
}

function requireSha(value: unknown, label: string) {
  if (typeof value !== 'string' || !sha256.test(value)) fail(`Valid ${label} hash required`);
  return value;
}

function requireReason(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 120)
    fail('Safe reason code required');
  return value.trim();
}

function requireCallback(value: unknown) {
  if (typeof value !== 'string' || value.trim().length < 8 || value.trim().length > 160)
    fail('Bound callback identifier required');
  return value.trim();
}

function requireCitation(value: HealthVaultExecutionCitation) {
  if (!Number.isInteger(value.pageNumber) || value.pageNumber < 1 || value.pageNumber > 10000)
    fail('Valid citation page required');
  const locator = value.sourceLocator;
  if (!locator || typeof locator !== 'object' || typeof locator.kind !== 'string')
    fail('Coordinate-only source citation required');
  const allowed = new Set([
    'kind',
    'start',
    'end',
    'x',
    'y',
    'width',
    'height',
    'rotation',
    'confidence',
  ]);
  const entries = Object.entries(locator);
  if (entries.length > allowed.size || JSON.stringify(locator).length > 2048)
    fail('Coordinate-only source citation required');
  for (const [key, entry] of entries) {
    if (key.length > 64 || !allowed.has(key)) fail('Coordinate-only source citation required');
    if (key === 'kind') {
      if (typeof entry !== 'string' || !entry.trim() || entry.length > 64)
        fail('Coordinate-only source citation required');
    } else if (
      entry !== null &&
      !(
        (typeof entry === 'number' && Number.isFinite(entry)) ||
        typeof entry === 'boolean'
      )
    ) {
      fail('Coordinate-only source citation required');
    }
  }
  return { pageNumber: value.pageNumber, sourceLocator: { ...locator } };
}

function documentPayload(input: { documentId: string; versionId: string }) {
  return {
    documentId: requireUuid(input.documentId, 'document identifier'),
    versionId: requireUuid(input.versionId, 'document version identifier'),
  };
}

/**
 * The application-facing server authority for document processing. It is not
 * a scanner/OCR implementation: vendor adapters remain externally provisioned
 * server workers, while this service durably owns the state transitions.
 */
export class HealthVaultProcessingAuthorityService {
  constructor(private readonly repository: HealthVaultProcessingRepository) {}

  async quarantineScan(
    authorization: AccountAuthorization,
    input: {
      commandKey: string;
      documentId: string;
      versionId: string;
      scannerAuthorityId: string;
      adapterName: string;
      adapterVersion: string;
    }
  ) {
    return this.repository.apply(
      trustedActor(authorization),
      requireKey(input.commandKey),
      'scan.quarantine',
      {
        ...documentPayload(input),
        scannerAuthorityId: requireAuthority(input.scannerAuthorityId, 'scanner'),
        adapterName: requireOpaqueName(input.adapterName, 'scanner adapter'),
        adapterVersion: requireVersion(input.adapterVersion, 'scanner adapter'),
      }
    );
  }

  async startScan(
    authorization: AccountAuthorization,
    input: {
      commandKey: string;
      documentId: string;
      versionId: string;
      scannerAuthorityId: string;
    }
  ) {
    return this.repository.apply(
      trustedActor(authorization),
      requireKey(input.commandKey),
      'scan.start',
      {
        ...documentPayload(input),
        scannerAuthorityId: requireAuthority(input.scannerAuthorityId, 'scanner'),
      }
    );
  }

  async completeScan(
    authorization: AccountAuthorization,
    input: {
      commandKey: string;
      documentId: string;
      versionId: string;
      scanExecutionId: string;
      scannerAuthorityId: string;
      callbackId: string;
      outcome: 'SAFE' | 'REJECTED';
      reasonCode: string;
    }
  ) {
    if (input.outcome !== 'SAFE' && input.outcome !== 'REJECTED')
      fail('Terminal scan outcome required');
    return this.repository.apply(
      trustedActor(authorization),
      requireKey(input.commandKey),
      'scan.callback',
      {
        ...documentPayload(input),
        scanExecutionId: requireUuid(input.scanExecutionId, 'scan execution identifier'),
        scannerAuthorityId: requireAuthority(input.scannerAuthorityId, 'scanner'),
        callbackId: requireCallback(input.callbackId),
        outcome: input.outcome,
        reasonCode: requireReason(input.reasonCode),
      }
    );
  }

  async beginExtraction(
    authorization: AccountAuthorization,
    input: {
      commandKey: string;
      documentId: string;
      versionId: string;
      extractorAuthorityId: string;
      extractorName: string;
      extractorVersion: string;
    }
  ) {
    return this.repository.apply(
      trustedActor(authorization),
      requireKey(input.commandKey),
      'extraction.begin',
      {
        ...documentPayload(input),
        extractorAuthorityId: requireAuthority(input.extractorAuthorityId, 'extractor'),
        extractorName: requireOpaqueName(input.extractorName, 'extractor'),
        extractorVersion: requireVersion(input.extractorVersion, 'extractor'),
      }
    );
  }

  async startExtraction(
    authorization: AccountAuthorization,
    input: {
      commandKey: string;
      documentId: string;
      versionId: string;
      executionId: string;
      extractorAuthorityId: string;
    }
  ) {
    return this.repository.apply(
      trustedActor(authorization),
      requireKey(input.commandKey),
      'extraction.start',
      {
        ...documentPayload(input),
        executionId: requireUuid(input.executionId, 'extractor execution identifier'),
        extractorAuthorityId: requireAuthority(input.extractorAuthorityId, 'extractor'),
      }
    );
  }

  async completeExtraction(
    authorization: AccountAuthorization,
    input: {
      commandKey: string;
      documentId: string;
      versionId: string;
      executionId: string;
      extractorAuthorityId: string;
      extractionId: string;
      outputSha256: string;
      citationSha256: string;
      citations: readonly HealthVaultExecutionCitation[];
    }
  ) {
    if (input.citations.length < 1 || input.citations.length > 10000)
      fail('At least one source citation required');
    return this.repository.apply(
      trustedActor(authorization),
      requireKey(input.commandKey),
      'extraction.complete',
      {
        ...documentPayload(input),
        executionId: requireUuid(input.executionId, 'extractor execution identifier'),
        extractorAuthorityId: requireAuthority(input.extractorAuthorityId, 'extractor'),
        extractionId: requireUuid(input.extractionId, 'extraction identifier'),
        outputSha256: requireSha(input.outputSha256, 'output'),
        citationSha256: requireSha(input.citationSha256, 'citation'),
        citations: input.citations.map(requireCitation),
      }
    );
  }

  async failExtraction(
    authorization: AccountAuthorization,
    input: {
      commandKey: string;
      documentId: string;
      versionId: string;
      executionId: string;
      extractorAuthorityId: string;
      reasonCode: string;
    }
  ) {
    return this.repository.apply(
      trustedActor(authorization),
      requireKey(input.commandKey),
      'extraction.fail',
      {
        ...documentPayload(input),
        executionId: requireUuid(input.executionId, 'extractor execution identifier'),
        extractorAuthorityId: requireAuthority(input.extractorAuthorityId, 'extractor'),
        reasonCode: requireReason(input.reasonCode),
      }
    );
  }

  async retryExtraction(
    authorization: AccountAuthorization,
    input: {
      commandKey: string;
      documentId: string;
      versionId: string;
      failedExecutionId: string;
      extractorAuthorityId: string;
    }
  ) {
    return this.repository.apply(
      trustedActor(authorization),
      requireKey(input.commandKey),
      'extraction.retry',
      {
        ...documentPayload(input),
        failedExecutionId: requireUuid(input.failedExecutionId, 'failed extractor execution identifier'),
        extractorAuthorityId: requireAuthority(input.extractorAuthorityId, 'extractor'),
      }
    );
  }

  async read(
    authorization: AccountAuthorization,
    documentId: string,
    versionId: string
  ) {
    return this.repository.read(
      trustedActor(authorization),
      requireUuid(documentId, 'document identifier'),
      requireUuid(versionId, 'document version identifier')
    );
  }

  /**
   * Fail-closed evidence bridge. It returns source coordinates only after the
   * same immutable version has both a SAFE scanner execution and a completed
   * extractor execution tied to the requested base extraction record.
   */
  async requireEvidenceForExtraction(
    authorization: AccountAuthorization,
    input: {
      documentId: string;
      versionId: string;
      extractionId: string;
    }
  ): Promise<HealthVaultProcessingEvidence> {
    const documentId = requireUuid(input.documentId, 'document identifier');
    const versionId = requireUuid(input.versionId, 'document version identifier');
    const extractionId = requireUuid(input.extractionId, 'extraction identifier');
    const snapshot = await this.read(authorization, documentId, versionId);
    if (snapshot.scan?.state !== 'SAFE')
      throw new HealthVaultError('Durable SAFE scan execution required', '42501');
    const execution = snapshot.extractions.find(
      (candidate) =>
        candidate.state === 'COMPLETED' && candidate.extractionId === extractionId
    );
    if (!execution)
      throw new HealthVaultError('Completed extraction execution required', '42501');
    const citations = snapshot.citations
      .filter((citation) => citation.executionId === execution.id)
      .map((citation) => ({
        pageNumber: citation.pageNumber,
        sourceLocator: { ...citation.sourceLocator },
      }));
    if (citations.length === 0)
      throw new HealthVaultError('Immutable source citation required', '42501');
    return {
      scanExecutionId: snapshot.scan.id,
      extractionExecutionId: execution.id,
      extractionId,
      citations,
    };
  }
}
