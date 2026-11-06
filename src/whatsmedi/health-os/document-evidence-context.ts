import type { PersonId } from '../identity/types'
import {
  requireTrustedSeekerPersonContext,
  seekerPersonContextAllows,
  type SeekerPersonContext,
} from '../health-context/seeker-person-context'
import type {
  HealthVaultFindingType,
  HealthVaultRepository,
  HealthVaultSnapshot,
  HealthVaultSourceLocator,
} from './document-vault'
import type { HealthVaultProcessingEvidenceReader } from './document-processing-authority'

/**
 * The narrow read port deliberately has the same shape as the existing Health
 * Vault repository. It can only be invoked with the actor/person held in a
 * branded SeekerPersonContext; it never accepts a client-supplied subject.
 */
export type DocumentEvidenceSnapshotReader = Pick<HealthVaultRepository, 'read'>

export type WithheldDocumentEvidenceReason =
  | 'no_clean_version'
  | 'extraction_not_completed'
  | 'identity_not_matched'
  | 'document_not_available'
  | 'missing_source_page'
  | 'processing_not_safe'
  | 'review_not_eligible'

export interface EvidenceGroundedDocumentFact {
  readonly personId: PersonId
  readonly document: Readonly<{
    id: string
    type: string
    title: string | null
    documentDate: string | null
    verificationStatus: string
    version: Readonly<{
      id: string
      number: number
      sha256: string
      mimeType: string
      byteSize: number
      scanStatus: 'clean'
      scannedAt: string | null
    }>
  }>
  readonly extraction: Readonly<{
    id: string
    extractorName: string
    extractorVersion: string
    status: 'completed'
    subjectMatchStatus: 'matched'
    pageCount: number
    createdAt: string
  }>
  readonly finding: Readonly<{
    id: string
    type: HealthVaultFindingType
    label: string
    extracted: Readonly<{
      valueText: string | null
      valueNumeric: number | null
      unit: string | null
      printedRange: string | null
      flag: string | null
    }>
    correction: Readonly<{
      state: 'uncorrected' | 'corrected'
      id: string | null
      label: string | null
      valueText: string | null
      valueNumeric: number | null
      unit: string | null
      printedRange: string | null
      flag: string | null
      reason: string | null
      createdAt: string | null
    }>
  }>
  readonly source: Readonly<{
    page: number
    locator: HealthVaultSourceLocator
  }>
  readonly review: Readonly<{
    documentVerificationStatus: string
    subjectMatchStatus: 'matched'
    state: 'reviewed' | 'requires_review'
  }>
  readonly provenance: Readonly<{
    kind: 'private_health_vault'
    documentId: string
    versionId: string
    extractionId: string
    findingId: string
    scanExecutionId: string
    extractionExecutionId: string
  }>
  readonly freshness: Readonly<{
    scannedAt: string | null
    extractedAt: string
  }>
  readonly consent: Readonly<{
    purpose: 'care_coordination'
    status: 'active'
    expiresAt: string | null
  }>
}

export interface EvidenceGroundedDocumentContext {
  readonly personId: PersonId
  readonly facts: readonly EvidenceGroundedDocumentFact[]
  readonly withheld: readonly Readonly<{
    documentId: string
    reason: WithheldDocumentEvidenceReason
  }>[]
  readonly safetyBoundary: Readonly<{
    modelInvocation: false
    diagnosis: false
    medicationChange: false
    privateObjectKey: false
  }>
}

export class DocumentEvidenceContextError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DocumentEvidenceContextError'
  }
}

function freeze<T extends object>(value: T): Readonly<T> {
  return Object.freeze(value)
}

function latestCompletedExtraction(
  snapshot: HealthVaultSnapshot,
  documentId: string,
  versionId: string,
) {
  return snapshot.extractions
    .filter(
      (extraction) =>
        extraction.documentId === documentId &&
        extraction.versionId === versionId &&
        extraction.status === 'completed',
    )
    .sort(
      (left, right) =>
        left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id),
    )
    .at(-1)
}

function canonicalLocator(locator: HealthVaultSourceLocator) {
  return JSON.stringify(
    Object.fromEntries(Object.entries(locator).sort(([left], [right]) => left.localeCompare(right))),
  )
}

/**
 * Prepares only already-authorised, clean, identity-matched, source-cited
 * Health Vault evidence for a future model boundary. The result is evidence,
 * not a diagnosis or a clinical fact, and deliberately contains no object key
 * or raw document bytes.
 */
export class DocumentEvidenceContextService {
  constructor(
    private readonly repository: DocumentEvidenceSnapshotReader,
    private readonly processing: HealthVaultProcessingEvidenceReader,
  ) {}

  async prepare(
    seekerContext: SeekerPersonContext,
  ): Promise<EvidenceGroundedDocumentContext> {
    let context: SeekerPersonContext
    try {
      context = requireTrustedSeekerPersonContext(seekerContext)
    } catch {
      throw new DocumentEvidenceContextError(
        'Server-derived seeker person context required for document evidence',
      )
    }
    if (context.consent.purpose !== 'care_coordination') {
      throw new DocumentEvidenceContextError(
        'Care-coordination consent is required for document evidence context',
      )
    }
    if (!seekerPersonContextAllows(context, 'VIEW_REPORTS')) {
      throw new DocumentEvidenceContextError(
        'Document-report scope is required for document evidence context',
      )
    }

    // The server-only Health Vault read rechecks current membership and
    // consent. A context captured before a revocation cannot bypass that RPC.
    const snapshot = await this.repository.read(context.actor, context.personId)
    return this.build(context, snapshot)
  }

  private async build(
    context: SeekerPersonContext,
    snapshot: HealthVaultSnapshot,
  ): Promise<EvidenceGroundedDocumentContext> {
    const facts: EvidenceGroundedDocumentFact[] = []
    const withheld: Array<{ documentId: string; reason: WithheldDocumentEvidenceReason }> = []
    const corrections = new Map(
      snapshot.corrections.map((correction) => [correction.findingId, correction]),
    )

    for (const document of snapshot.documents) {
      if (
        document.verificationStatus === 'rejected' ||
        document.verificationStatus === 'superseded'
      ) {
        withheld.push({ documentId: document.id, reason: 'document_not_available' })
        continue
      }

      // Never fall back to an older clean version when the current version is
      // quarantined, rejected, or failed. The caller must resolve the current
      // document state before a later model boundary can receive any evidence.
      const version = snapshot.versions
        .filter((candidate) => candidate.documentId === document.id)
        .sort(
          (left, right) =>
            left.versionNumber - right.versionNumber || left.id.localeCompare(right.id),
        )
        .at(-1)
      if (!version || version.scanStatus !== 'clean') {
        withheld.push({ documentId: document.id, reason: 'no_clean_version' })
        continue
      }

      const extraction = latestCompletedExtraction(snapshot, document.id, version.id)
      if (!extraction) {
        withheld.push({ documentId: document.id, reason: 'extraction_not_completed' })
        continue
      }
      if (extraction.subjectMatchStatus !== 'matched') {
        withheld.push({ documentId: document.id, reason: 'identity_not_matched' })
        continue
      }
      // Model-ready evidence must have a reviewed document, not merely an
      // extractor output. A later review/correction may change the evidence
      // without rewriting the raw source rows.
      if (document.verificationStatus !== 'verified') {
        withheld.push({ documentId: document.id, reason: 'review_not_eligible' })
        continue
      }

      let processingEvidence
      try {
        processingEvidence = await this.processing.requireEvidenceForExtraction(context.actor, {
          documentId: document.id,
          versionId: version.id,
          extractionId: extraction.id,
        })
      } catch {
        withheld.push({ documentId: document.id, reason: 'processing_not_safe' })
        continue
      }

      const pages = new Set(
        snapshot.pages
          .filter((page) => page.versionId === version.id)
          .map((page) => page.pageNumber),
      )
      const findings = snapshot.findings.filter(
        (finding) =>
          finding.documentId === document.id &&
          finding.versionId === version.id &&
          finding.extractionId === extraction.id,
      )
      if (
        findings.some(
          (finding) =>
            !pages.has(finding.sourcePage) ||
            !processingEvidence.citations.some(
              (citation) =>
                citation.pageNumber === finding.sourcePage &&
                canonicalLocator(citation.sourceLocator) === canonicalLocator(finding.sourceLocator),
            ),
        )
      ) {
        withheld.push({ documentId: document.id, reason: 'missing_source_page' })
        continue
      }

      for (const finding of findings) {
        const correction = corrections.get(finding.id)
        facts.push(
          freeze({
            personId: context.personId,
            document: freeze({
              id: document.id,
              type: document.documentType,
              title: document.title,
              documentDate: document.documentDate,
              verificationStatus: document.verificationStatus,
              version: freeze({
                id: version.id,
                number: version.versionNumber,
                sha256: version.sha256,
                mimeType: version.mimeType,
                byteSize: version.byteSize,
                scanStatus: 'clean' as const,
                scannedAt: version.scannedAt,
              }),
            }),
            extraction: freeze({
              id: extraction.id,
              extractorName: extraction.extractorName,
              extractorVersion: extraction.extractorVersion,
              status: 'completed' as const,
              subjectMatchStatus: 'matched' as const,
              pageCount: extraction.pageCount,
              createdAt: extraction.createdAt,
            }),
            finding: freeze({
              id: finding.id,
              type: finding.findingType,
              label: finding.label,
              extracted: freeze({
                valueText: finding.valueText,
                valueNumeric: finding.valueNumeric,
                unit: finding.unit,
                printedRange: finding.printedRange,
                flag: finding.flag,
              }),
              correction: freeze(
                correction
                  ? {
                      state: 'corrected' as const,
                      id: correction.id,
                      label: correction.correctedLabel,
                      valueText: correction.correctedValueText,
                      valueNumeric: correction.correctedValueNumeric,
                      unit: correction.correctedUnit,
                      printedRange: correction.correctedPrintedRange,
                      flag: correction.correctedFlag,
                      reason: correction.reason,
                      createdAt: correction.createdAt,
                    }
                  : {
                      state: 'uncorrected' as const,
                      id: null,
                      label: null,
                      valueText: null,
                      valueNumeric: null,
                      unit: null,
                      printedRange: null,
                      flag: null,
                      reason: null,
                      createdAt: null,
                    },
              ),
            }),
            source: freeze({
              page: finding.sourcePage,
              locator: freeze({ ...finding.sourceLocator }),
            }),
            review: freeze({
              documentVerificationStatus: document.verificationStatus,
              subjectMatchStatus: 'matched' as const,
              state:
                document.verificationStatus === 'verified'
                  ? ('reviewed' as const)
                  : ('requires_review' as const),
            }),
            provenance: freeze({
              kind: 'private_health_vault' as const,
              documentId: document.id,
              versionId: version.id,
              extractionId: extraction.id,
              findingId: finding.id,
              scanExecutionId: processingEvidence.scanExecutionId,
              extractionExecutionId: processingEvidence.extractionExecutionId,
            }),
            freshness: freeze({
              scannedAt: version.scannedAt,
              extractedAt: extraction.createdAt,
            }),
            consent: freeze({
              purpose: 'care_coordination' as const,
              status: 'active' as const,
              expiresAt: context.consent.expiresAt,
            }),
          }),
        )
      }
    }

    return freeze({
      personId: context.personId,
      facts: Object.freeze(facts),
      withheld: Object.freeze(withheld.map((item) => freeze(item))),
      safetyBoundary: freeze({
        modelInvocation: false as const,
        diagnosis: false as const,
        medicationChange: false as const,
        privateObjectKey: false as const,
      }),
    })
  }
}
