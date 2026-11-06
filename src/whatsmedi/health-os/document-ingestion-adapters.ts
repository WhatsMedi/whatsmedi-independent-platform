import type { AccountAuthorization } from '../operations/account-authorization';
import { isAccountAuthorization } from '../operations/account-authorization';
import type { PersonId } from '../identity/types';
import type {
  HealthVaultFindingType,
  HealthVaultMime,
  HealthVaultScanStatus,
  HealthVaultSourceLocator,
} from './document-vault';

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sha256 = /^[a-f0-9]{64}$/;

/**
 * Opaque, server-worker-only scan job. It intentionally carries metadata and
 * a private storage reference, never a browser URL, a public path, or source
 * bytes. The durable Health Vault RPC remains the final account/person/consent
 * authority for the document and version.
 */
export interface HealthVaultScanJob {
  personId: PersonId;
  documentId: string;
  versionId: string;
  versionSha256: string;
  mimeType: HealthVaultMime;
  byteSize: number;
  /** Server-owned object reference; it is never returned to a caller. */
  privateObjectReference: string;
  commandKey: string;
}

export interface HealthVaultScanDecision {
  status: HealthVaultScanStatus;
  scannerProvider: string;
  scannerVersion: string;
  /** Opaque vendor/job correlation only; do not place raw content here. */
  scannerReference: string;
  /** A compact safe reason code for internal audit correlation. */
  reasonCode: string;
}

/**
 * Vendor-neutral server boundary. A real scanner can fetch the private object
 * with server credentials; a browser never receives this port or its inputs.
 */
export interface HealthVaultScannerAdapter {
  scan(job: Readonly<HealthVaultScanJob>): Promise<HealthVaultScanDecision>;
}

/**
 * Explicit deterministic adapter for local tests only. It is deliberately not
 * a malware scanner and cannot be configured as a production provider.
 */
export class DeterministicHealthVaultScannerAdapter
  implements HealthVaultScannerAdapter
{
  constructor(private readonly decision: Readonly<HealthVaultScanDecision>) {}

  async scan(): Promise<HealthVaultScanDecision> {
    return { ...this.decision };
  }
}

export interface HealthVaultScanAuthorityPort {
  attestScan(
    actor: AccountAuthorization,
    input: {
      personId: PersonId;
      commandKey: string;
      documentId: string;
      versionId: string;
      scanStatus: HealthVaultScanStatus;
      scannerAuthorityId: string;
      scannerReference: string;
    }
  ): Promise<unknown>;
}

export interface HealthVaultExtractionFinding {
  findingType: HealthVaultFindingType;
  label: string;
  valueText?: string | null;
  valueNumeric?: number | null;
  unit?: string | null;
  printedRange?: string | null;
  flag?: string | null;
  sourcePage: number;
  sourceLocator: HealthVaultSourceLocator;
}

export interface HealthVaultExtractionDecision {
  extractorName: string;
  extractorVersion: string;
  status: 'completed' | 'failed';
  subjectMatchStatus: 'unassessed' | 'possible_mismatch' | 'matched';
  pages: readonly {
    pageNumber: number;
    pageSha256?: string | null;
  }[];
  findings: readonly HealthVaultExtractionFinding[];
}

export interface HealthVaultExtractorAdapter {
  extract(
    job: Readonly<
      Pick<
        HealthVaultScanJob,
        | 'documentId'
        | 'versionId'
        | 'versionSha256'
        | 'mimeType'
        | 'byteSize'
        | 'privateObjectReference'
      >
    >
  ): Promise<HealthVaultExtractionDecision>;
}

/** Test-only extraction adapter. It exposes only synthetic metadata/results. */
export class DeterministicHealthVaultExtractorAdapter
  implements HealthVaultExtractorAdapter
{
  constructor(private readonly decision: Readonly<HealthVaultExtractionDecision>) {}

  async extract(): Promise<HealthVaultExtractionDecision> {
    return {
      ...this.decision,
      pages: this.decision.pages.map((page) => ({ ...page })),
      findings: this.decision.findings.map((finding) => ({
        ...finding,
        sourceLocator: { ...finding.sourceLocator },
      })),
    };
  }
}

export interface HealthVaultExtractionAuthorityPort {
  addPage(
    actor: AccountAuthorization,
    input: {
      personId: PersonId;
      commandKey: string;
      documentId: string;
      versionId: string;
      pageNumber: number;
      pageSha256?: string | null;
    }
  ): Promise<unknown>;
  recordExtraction(
    actor: AccountAuthorization,
    input: {
      personId: PersonId;
      commandKey: string;
      documentId: string;
      versionId: string;
      extractorName: string;
      extractorVersion: string;
      status: 'completed' | 'failed';
      subjectMatchStatus: 'unassessed' | 'possible_mismatch' | 'matched';
      pageCount: number;
    }
  ): Promise<{ extractionId?: string }>;
  recordFinding(
    actor: AccountAuthorization,
    input: HealthVaultExtractionFinding & {
      personId: PersonId;
      commandKey: string;
      documentId: string;
      versionId: string;
      extractionId: string;
    }
  ): Promise<unknown>;
}

export class HealthVaultIngestionAuthorityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HealthVaultIngestionAuthorityError';
  }
}

function fail(message: string): never {
  throw new HealthVaultIngestionAuthorityError(message);
}

function requireServerActor(actor: AccountAuthorization) {
  if (!isAccountAuthorization(actor)) fail('Server-derived account authority required');
  return actor;
}

function requireJob(job: HealthVaultScanJob) {
  if (
    !uuid.test(job.personId) ||
    !uuid.test(job.documentId) ||
    !uuid.test(job.versionId) ||
    !sha256.test(job.versionSha256) ||
    !['application/pdf', 'image/png', 'image/jpeg'].includes(job.mimeType) ||
    !Number.isInteger(job.byteSize) ||
    job.byteSize < 4 ||
    job.byteSize > 10485760 ||
    !job.privateObjectReference ||
    job.privateObjectReference.length > 512 ||
    /^https?:\/\//i.test(job.privateObjectReference) ||
    !job.commandKey ||
    job.commandKey.length > 160
  ) {
    fail('Invalid private Health Vault ingestion job');
  }
  return job;
}

function requireDecision(decision: HealthVaultScanDecision) {
  if (
    !['clean', 'rejected', 'failed'].includes(decision.status) ||
    !/^[a-z][a-z0-9_-]{2,119}$/.test(decision.scannerProvider) ||
    !decision.scannerVersion.trim() ||
    decision.scannerVersion.length > 120 ||
    !decision.scannerReference.trim() ||
    decision.scannerReference.length > 120 ||
    !decision.reasonCode.trim() ||
    decision.reasonCode.length > 120
  ) {
    fail('Invalid scanner decision');
  }
  return decision;
}

function command(base: string, suffix: string) {
  const key = `${base}:${suffix}`;
  if (key.length > 200) fail('Ingestion idempotency key too long');
  return key;
}

/**
 * Executes an approved scanner adapter under a server-owned scanner actor.
 * The database enforces independently approved scanner authority and accepts
 * only a one-way pending_scan -> terminal attestation transition.
 */
export class HealthVaultScannerAuthorityRunner {
  constructor(
    private readonly scannerActor: AccountAuthorization,
    private readonly scannerAuthorityId: string,
    private readonly scanner: HealthVaultScannerAdapter,
    private readonly vault: HealthVaultScanAuthorityPort
  ) {}

  async scanAndAttest(job: HealthVaultScanJob) {
    const actor = requireServerActor(this.scannerActor);
    const trustedJob = requireJob(job);
    if (!/^[a-z][a-z0-9_-]{2,119}$/.test(this.scannerAuthorityId))
      fail('Approved scanner authority required');
    const decision = requireDecision(await this.scanner.scan(trustedJob));
    // The compact reference is intentionally opaque: no source bytes, document
    // title, person identifier, or reason text leave the server worker.
    const reference = `${decision.scannerProvider}@${decision.scannerVersion}:${decision.scannerReference}`;
    return this.vault.attestScan(actor, {
      personId: trustedJob.personId,
      commandKey: command(trustedJob.commandKey, 'scan'),
      documentId: trustedJob.documentId,
      versionId: trustedJob.versionId,
      scanStatus: decision.status,
      scannerAuthorityId: this.scannerAuthorityId,
      scannerReference: reference,
    });
  }
}

/**
 * Performs evidence extraction only for a durable clean version. The database
 * revalidates that status on every write, so a forged caller flag cannot cause
 * extraction of a pending, rejected, or failed document.
 */
export class HealthVaultExtractorAuthorityRunner {
  constructor(
    private readonly extractorActor: AccountAuthorization,
    private readonly extractor: HealthVaultExtractorAdapter,
    private readonly vault: HealthVaultExtractionAuthorityPort
  ) {}

  async extractSafe(job: HealthVaultScanJob, persistedScanStatus: 'clean') {
    const actor = requireServerActor(this.extractorActor);
    const trustedJob = requireJob(job);
    if (persistedScanStatus !== 'clean')
      fail('Only a durable clean document may enter extraction');
    const decision = await this.extractor.extract({
      documentId: trustedJob.documentId,
      versionId: trustedJob.versionId,
      versionSha256: trustedJob.versionSha256,
      mimeType: trustedJob.mimeType,
      byteSize: trustedJob.byteSize,
      privateObjectReference: trustedJob.privateObjectReference,
    });
    if (
      !decision.extractorName.trim() ||
      decision.extractorName.length > 120 ||
      !decision.extractorVersion.trim() ||
      decision.extractorVersion.length > 120 ||
      !['completed', 'failed'].includes(decision.status) ||
      !['unassessed', 'possible_mismatch', 'matched'].includes(
        decision.subjectMatchStatus
      ) ||
      decision.pages.length < 1 ||
      decision.pages.length > 10000
    ) {
      fail('Invalid extractor decision');
    }

    for (const page of decision.pages) {
      if (!Number.isInteger(page.pageNumber) || page.pageNumber < 1 || page.pageNumber > 10000)
        fail('Invalid extracted page');
      if (page.pageSha256 != null && !sha256.test(page.pageSha256))
        fail('Invalid extracted page hash');
      await this.vault.addPage(actor, {
        personId: trustedJob.personId,
        commandKey: command(trustedJob.commandKey, `page-${page.pageNumber}`),
        documentId: trustedJob.documentId,
        versionId: trustedJob.versionId,
        pageNumber: page.pageNumber,
        pageSha256: page.pageSha256 ?? null,
      });
    }

    const recorded = await this.vault.recordExtraction(actor, {
      personId: trustedJob.personId,
      commandKey: command(trustedJob.commandKey, 'extract'),
      documentId: trustedJob.documentId,
      versionId: trustedJob.versionId,
      extractorName: decision.extractorName,
      extractorVersion: decision.extractorVersion,
      status: decision.status,
      subjectMatchStatus: decision.subjectMatchStatus,
      pageCount: decision.pages.length,
    });

    if (decision.status !== 'completed') return recorded;
    if (!recorded.extractionId) fail('Extraction result identifier required');
    for (const [index, finding] of decision.findings.entries()) {
      await this.vault.recordFinding(actor, {
        ...finding,
        personId: trustedJob.personId,
        commandKey: command(trustedJob.commandKey, `finding-${index + 1}`),
        documentId: trustedJob.documentId,
        versionId: trustedJob.versionId,
        extractionId: recorded.extractionId,
      });
    }
    return recorded;
  }
}
