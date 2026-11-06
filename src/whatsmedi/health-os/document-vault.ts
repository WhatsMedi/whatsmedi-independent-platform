import type { AccountAuthorization } from '../operations/account-authorization';
import { isAccountAuthorization } from '../operations/account-authorization';
import type { PersonId } from '../identity/types';
import {
  requireTrustedSeekerPersonContext,
  seekerPersonContextAllows,
  type SeekerPersonContext,
} from '../health-context/seeker-person-context';
import {
  prepareDocumentReview,
  type PreparedDocumentReview,
} from './document-review-preparation';

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sha256 = /^[a-f0-9]{64}$/;
const date = /^\d{4}-\d\d-\d\d$/;

export type HealthVaultDocumentType =
  | 'report'
  | 'prescription'
  | 'diagnostic_document'
  | 'other';
export type HealthVaultMime =
  | 'application/pdf'
  | 'image/png'
  | 'image/jpeg';
export type HealthVaultScanStatus = 'clean' | 'rejected' | 'failed';
export type HealthVaultExtractionStatus = 'completed' | 'failed';
export type HealthVaultSubjectMatchStatus =
  | 'unassessed'
  | 'possible_mismatch'
  | 'matched';
export type HealthVaultFindingType =
  | 'person'
  | 'date'
  | 'test_name'
  | 'value'
  | 'unit'
  | 'printed_range'
  | 'flag'
  | 'unreadable'
  | 'ambiguous_field';

export interface HealthVaultSourceLocator {
  /** A page-relative, non-content locator, for example a text range or region. */
  kind: string;
  [key: string]: string | number | boolean | null;
}

export interface RegisterHealthVaultDocument {
  personId: PersonId;
  commandKey: string;
  documentType: HealthVaultDocumentType;
  title: string;
  /** Opaque private object key. URLs, public paths and filenames are forbidden. */
  storageKey: string;
  sha256: string;
  mimeType: HealthVaultMime;
  byteSize: number;
  documentDate?: string | null;
}

/** Input for an authenticated seeker surface: the subject comes only from a
 * trusted SeekerPersonContext, never a body/query/WebView person field. */
export type RegisterHealthVaultDocumentForSeeker = Omit<
  RegisterHealthVaultDocument,
  'personId'
>;

export interface AttestHealthVaultScan {
  personId: PersonId;
  commandKey: string;
  documentId: string;
  versionId: string;
  scanStatus: HealthVaultScanStatus;
  /** Explicitly approved, revocable scanner authority; never inferred from a caller. */
  scannerAuthorityId: string;
  /** Opaque scanner correlation, never a result payload or document content. */
  scannerReference: string;
}

export interface AddHealthVaultPage {
  personId: PersonId;
  commandKey: string;
  documentId: string;
  versionId: string;
  pageNumber: number;
  pageSha256?: string | null;
}

export interface RecordHealthVaultExtraction {
  personId: PersonId;
  commandKey: string;
  documentId: string;
  versionId: string;
  extractorName: string;
  extractorVersion: string;
  status: HealthVaultExtractionStatus;
  subjectMatchStatus: HealthVaultSubjectMatchStatus;
  pageCount: number;
}

export interface RecordHealthVaultFinding {
  personId: PersonId;
  commandKey: string;
  documentId: string;
  versionId: string;
  extractionId: string;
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

export interface CorrectHealthVaultFinding {
  personId: PersonId;
  commandKey: string;
  documentId: string;
  versionId: string;
  extractionId: string;
  findingId: string;
  correctedLabel: string;
  correctedValueText?: string | null;
  correctedValueNumeric?: number | null;
  correctedUnit?: string | null;
  correctedPrintedRange?: string | null;
  correctedFlag?: string | null;
  reason: string;
}

export interface HealthVaultCommandResult {
  documentId: string;
  versionId: string;
  extractionId?: string;
  findingId?: string;
  correctionId?: string;
  pageId?: string;
  pageNumber?: number;
  scanStatus?: 'pending_scan' | HealthVaultScanStatus;
  status?: HealthVaultExtractionStatus;
  subjectMatchStatus?: HealthVaultSubjectMatchStatus;
  replayed: boolean;
}

export interface HealthVaultSnapshot {
  documents: {
    id: string;
    documentType: HealthVaultDocumentType;
    title: string | null;
    documentDate: string | null;
    extractionStatus: string;
    verificationStatus: string;
  }[];
  versions: {
    id: string;
    documentId: string;
    versionNumber: number;
    sha256: string;
    mimeType: HealthVaultMime;
    byteSize: number;
    scanStatus: 'pending_scan' | HealthVaultScanStatus;
    scannedAt: string | null;
  }[];
  pages: {
    id: string;
    documentId: string;
    versionId: string;
    pageNumber: number;
    pageSha256: string | null;
  }[];
  extractions: {
    id: string;
    documentId: string;
    versionId: string;
    extractorName: string;
    extractorVersion: string;
    status: HealthVaultExtractionStatus;
    subjectMatchStatus: HealthVaultSubjectMatchStatus;
    pageCount: number;
    createdAt: string;
  }[];
  findings: {
    id: string;
    documentId: string;
    versionId: string;
    extractionId: string;
    findingType: HealthVaultFindingType;
    label: string;
    valueText: string | null;
    valueNumeric: number | null;
    unit: string | null;
    printedRange: string | null;
    flag: string | null;
    sourcePage: number;
    sourceLocator: HealthVaultSourceLocator;
    /** A correction exists; callers must use the correction, not this raw value. */
    superseded: boolean;
  }[];
  corrections: {
    id: string;
    findingId: string;
    correctedLabel: string;
    correctedValueText: string | null;
    correctedValueNumeric: number | null;
    correctedUnit: string | null;
    correctedPrintedRange: string | null;
    correctedFlag: string | null;
    reason: string;
    createdAt: string;
  }[];
}

export type HealthVaultOperation =
  | 'register'
  | 'attest_scan'
  | 'add_page'
  | 'record_extraction'
  | 'record_finding'
  | 'correct_finding';

export interface HealthVaultRepository {
  apply(
    actor: AccountAuthorization,
    commandKey: string,
    operation: HealthVaultOperation,
    payload: Record<string, unknown>
  ): Promise<HealthVaultCommandResult>;
  read(
    actor: AccountAuthorization,
    personId: PersonId
  ): Promise<HealthVaultSnapshot>;
}

export class HealthVaultError extends Error {
  constructor(
    message: string,
    readonly code: string
  ) {
    super(message);
  }
}

function fail(message: string): never {
  throw new HealthVaultError(message, '22023');
}

function actor(value: AccountAuthorization) {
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
    fail('Malformed Health Vault idempotency key');
  return value;
}

function optionalText(value: unknown, label: string, limit: number) {
  if (value == null) return null;
  if (typeof value !== 'string' || value.length > limit)
    fail(`Malformed ${label}`);
  return value;
}

function requireText(value: unknown, label: string, limit: number) {
  const result = optionalText(value, label, limit);
  if (!result?.trim()) fail(`${label} required`);
  return result;
}

function optionalNumber(value: unknown, label: string) {
  if (value == null) return null;
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    Math.abs(value) > Number.MAX_SAFE_INTEGER
  )
    fail(`Malformed ${label}`);
  return value;
}

function requirePageNumber(value: unknown, label = 'page number') {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > 10000
  )
    fail(`Malformed ${label}`);
  return value;
}

function requireStorageKey(
  value: unknown,
  accountId: string,
  personId: string
) {
  if (
    typeof value !== 'string' ||
    !new RegExp(
      `^health-vault/${accountId}/${personId}/[0-9a-f-]{36}$`,
      'i'
    ).test(value)
  )
    fail('Private account/person-bound storage key required');
  return value;
}

function requireLocator(value: unknown) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    !('kind' in value) ||
    typeof (value as { kind?: unknown }).kind !== 'string' ||
    !String((value as { kind: string }).kind).trim() ||
    Object.keys(value).length > 16 ||
    JSON.stringify(value).length > 2048
  )
    fail('Exact non-content source locator required');
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (
      item !== null &&
      !['string', 'number', 'boolean'].includes(typeof item)
    )
      fail('Malformed source locator');
    if (key.length > 64 || (typeof item === 'string' && item.length > 512))
      fail('Oversized source locator');
    if (typeof item === 'number' && (!Number.isFinite(item) || Math.abs(item) > Number.MAX_SAFE_INTEGER))
      fail('Malformed source locator');
  }
  return value as HealthVaultSourceLocator;
}

/**
 * Server-side-only private document provenance service.
 *
 * It deliberately accepts AccountAuthorization, not a caller-provided actor,
 * person or account. A future seeker WebView/WhatsApp upload adapter must
 * derive a trusted patient context before it can invoke this boundary.
 */
export class HealthVaultService {
  constructor(private readonly repository: HealthVaultRepository) {}

  async register(
    authorization: AccountAuthorization,
    input: RegisterHealthVaultDocument
  ) {
    const trusted = actor(authorization);
    const personId = requireUuid(input.personId, 'person identifier') as PersonId;
    const commandKey = requireKey(input.commandKey);
    if (!['report', 'prescription', 'diagnostic_document', 'other'].includes(input.documentType))
      fail('Unsupported document type');
    const title = requireText(input.title, 'Document title', 240);
    const storageKey = requireStorageKey(input.storageKey, trusted.accountId, personId);
    if (typeof input.sha256 !== 'string' || !sha256.test(input.sha256))
      fail('Canonical SHA-256 required');
    if (!['application/pdf', 'image/png', 'image/jpeg'].includes(input.mimeType))
      fail('Unsupported document MIME type');
    if (!Number.isInteger(input.byteSize) || input.byteSize < 4 || input.byteSize > 10485760)
      fail('Invalid private document size');
    if (input.documentDate != null && (typeof input.documentDate !== 'string' || !date.test(input.documentDate)))
      fail('Malformed document date');
    return this.repository.apply(trusted, commandKey, 'register', {
      personId,
      documentType: input.documentType,
      title,
      storageKey,
      sha256: input.sha256,
      mimeType: input.mimeType,
      byteSize: input.byteSize,
      documentDate: input.documentDate ?? null,
    });
  }

  /**
   * Canonical authenticated seeker entry point for a private document.
   * Legacy server-to-server `register` remains for scanner/extractor workflow
   * compatibility, but browser/WhatsApp adapters must use this method.
   */
  async registerForSeeker(
    context: SeekerPersonContext,
    input: RegisterHealthVaultDocumentForSeeker
  ) {
    const trusted = requireTrustedSeekerPersonContext(context);
    if (trusted.relationship === 'caregiver')
      throw new HealthVaultError(
        'Caregiver document registration requires separate explicit authority',
        '42501'
      );
    return this.register(trusted.actor, {
      ...input,
      personId: trusted.personId,
    });
  }

  async attestScan(
    authorization: AccountAuthorization,
    input: AttestHealthVaultScan
  ) {
    const trusted = actor(authorization);
    const personId = requireUuid(input.personId, 'person identifier') as PersonId;
    const scanStatus = input.scanStatus;
    if (!['clean', 'rejected', 'failed'].includes(scanStatus))
      fail('Unsupported scan status');
    if (!/^[a-z][a-z0-9_-]{2,119}$/.test(input.scannerAuthorityId))
      fail('Approved scanner authority required');
    return this.repository.apply(trusted, requireKey(input.commandKey), 'attest_scan', {
      personId,
      documentId: requireUuid(input.documentId, 'document identifier'),
      versionId: requireUuid(input.versionId, 'document version identifier'),
      scanStatus,
      scannerAuthorityId: input.scannerAuthorityId,
      scannerReference: requireText(input.scannerReference, 'Scanner reference', 240),
    });
  }

  async addPage(authorization: AccountAuthorization, input: AddHealthVaultPage) {
    const trusted = actor(authorization);
    const pageSha256 = input.pageSha256 ?? null;
    if (pageSha256 !== null && (typeof pageSha256 !== 'string' || !sha256.test(pageSha256)))
      fail('Malformed page SHA-256');
    return this.repository.apply(trusted, requireKey(input.commandKey), 'add_page', {
      personId: requireUuid(input.personId, 'person identifier'),
      documentId: requireUuid(input.documentId, 'document identifier'),
      versionId: requireUuid(input.versionId, 'document version identifier'),
      pageNumber: requirePageNumber(input.pageNumber),
      pageSha256,
    });
  }

  async recordExtraction(
    authorization: AccountAuthorization,
    input: RecordHealthVaultExtraction
  ) {
    const trusted = actor(authorization);
    if (!['completed', 'failed'].includes(input.status))
      fail('Unsupported extraction status');
    if (!['unassessed', 'possible_mismatch', 'matched'].includes(input.subjectMatchStatus))
      fail('Unsupported subject-match status');
    return this.repository.apply(trusted, requireKey(input.commandKey), 'record_extraction', {
      personId: requireUuid(input.personId, 'person identifier'),
      documentId: requireUuid(input.documentId, 'document identifier'),
      versionId: requireUuid(input.versionId, 'document version identifier'),
      extractorName: requireText(input.extractorName, 'Extractor name', 120),
      extractorVersion: requireText(input.extractorVersion, 'Extractor version', 120),
      status: input.status,
      subjectMatchStatus: input.subjectMatchStatus,
      pageCount: requirePageNumber(input.pageCount, 'page count'),
    });
  }

  async recordFinding(
    authorization: AccountAuthorization,
    input: RecordHealthVaultFinding
  ) {
    const trusted = actor(authorization);
    if (![
      'person', 'date', 'test_name', 'value', 'unit', 'printed_range', 'flag',
      'unreadable', 'ambiguous_field',
    ].includes(input.findingType)) fail('Unsupported finding type');
    return this.repository.apply(trusted, requireKey(input.commandKey), 'record_finding', {
      personId: requireUuid(input.personId, 'person identifier'),
      documentId: requireUuid(input.documentId, 'document identifier'),
      versionId: requireUuid(input.versionId, 'document version identifier'),
      extractionId: requireUuid(input.extractionId, 'extraction identifier'),
      findingType: input.findingType,
      label: requireText(input.label, 'Finding label', 240),
      valueText: optionalText(input.valueText, 'finding value', 4000),
      valueNumeric: optionalNumber(input.valueNumeric, 'finding number'),
      unit: optionalText(input.unit, 'finding unit', 120),
      printedRange: optionalText(input.printedRange, 'printed range', 500),
      flag: optionalText(input.flag, 'finding flag', 120),
      sourcePage: requirePageNumber(input.sourcePage),
      sourceLocator: requireLocator(input.sourceLocator),
    });
  }

  async correctFinding(
    authorization: AccountAuthorization,
    input: CorrectHealthVaultFinding
  ) {
    const trusted = actor(authorization);
    return this.repository.apply(trusted, requireKey(input.commandKey), 'correct_finding', {
      personId: requireUuid(input.personId, 'person identifier'),
      documentId: requireUuid(input.documentId, 'document identifier'),
      versionId: requireUuid(input.versionId, 'document version identifier'),
      extractionId: requireUuid(input.extractionId, 'extraction identifier'),
      findingId: requireUuid(input.findingId, 'finding identifier'),
      correctedLabel: requireText(input.correctedLabel, 'Corrected label', 240),
      correctedValueText: optionalText(input.correctedValueText, 'corrected value', 4000),
      correctedValueNumeric: optionalNumber(input.correctedValueNumeric, 'corrected number'),
      correctedUnit: optionalText(input.correctedUnit, 'corrected unit', 120),
      correctedPrintedRange: optionalText(input.correctedPrintedRange, 'corrected printed range', 500),
      correctedFlag: optionalText(input.correctedFlag, 'corrected flag', 120),
      reason: requireText(input.reason, 'Correction reason', 1000),
    });
  }

  async read(
    authorization: AccountAuthorization,
    personId: PersonId
  ): Promise<HealthVaultSnapshot> {
    return this.repository.read(actor(authorization), requireUuid(personId, 'person identifier') as PersonId);
  }

  /**
   * Context-bound document evidence read. A caregiver may read only under
   * VIEW_REPORTS; self/dependant access is already represented by the sealed
   * server-side relationship binding.
   */
  async readForSeeker(
    context: SeekerPersonContext
  ): Promise<HealthVaultSnapshot> {
    const trusted = requireTrustedSeekerPersonContext(context);
    if (!seekerPersonContextAllows(trusted, 'VIEW_REPORTS'))
      throw new HealthVaultError('Caregiver report scope required', '42501');
    return this.read(trusted.actor, trusted.personId);
  }

  /**
   * Gives a caller a deterministic, citation-bound clinician-review packet.
   * This is intentionally not a diagnosis, treatment instruction, or model
   * invocation; it preserves the document/extraction/correction distinction.
   */
  async prepareForCare(
    authorization: AccountAuthorization,
    personId: PersonId,
    documentId: string
  ): Promise<PreparedDocumentReview> {
    const trusted = actor(authorization);
    const verifiedPerson = requireUuid(personId, 'person identifier') as PersonId;
    const snapshot = await this.repository.read(trusted, verifiedPerson);
    return prepareDocumentReview(
      snapshot,
      requireUuid(documentId, 'document identifier')
    );
  }

  /** Context-bound citation packet for a later governed AI/review boundary. */
  async prepareForCareForSeeker(
    context: SeekerPersonContext,
    documentId: string
  ): Promise<PreparedDocumentReview> {
    const trusted = requireTrustedSeekerPersonContext(context);
    if (!seekerPersonContextAllows(trusted, 'VIEW_REPORTS'))
      throw new HealthVaultError('Caregiver report scope required', '42501');
    return this.prepareForCare(
      trusted.actor,
      trusted.personId,
      documentId
    );
  }
}
