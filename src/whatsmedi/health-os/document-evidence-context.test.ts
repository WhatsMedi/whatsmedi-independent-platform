import { randomUUID } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { authorizeAccountAccess } from '../operations/account-authorization'
import {
  SeekerPersonContextService,
  type ResolvedSeekerPersonSubject,
} from '../health-context/seeker-person-context'
import type { HealthVaultSnapshot } from './document-vault'
import type { HealthVaultProcessingEvidenceReader } from './document-processing-authority'
import {
  DocumentEvidenceContextError,
  DocumentEvidenceContextService,
} from './document-evidence-context'

function accountClient(accountId: string) {
  const row = { account_id: accountId, account_role: 'viewer' }
  const maybeSingle = vi.fn(async () => ({ data: row, error: null }))
  const eq = vi.fn(() => ({ eq, maybeSingle }))
  const select = vi.fn(() => ({ eq }))
  return { from: vi.fn(() => ({ select })) }
}

async function context(
  overrides: Partial<ResolvedSeekerPersonSubject> = {},
) {
  const accountId = overrides.accountId ?? randomUUID()
  const userId = overrides.actorUserId ?? randomUUID()
  const actor = await authorizeAccountAccess(accountClient(accountId) as never, {
    userId,
    minimumRole: 'viewer',
  })
  const subject: ResolvedSeekerPersonSubject = {
    accountId,
    actorUserId: userId,
    personId: randomUUID() as never,
    relationship: 'self',
    permittedScopes: [],
    consent: {
      purpose: 'care_coordination',
      status: 'active',
      expiresAt: null,
    },
    provenance: 'authenticated_seeker_binding',
    ...overrides,
    relationshipVersion: overrides.relationshipVersion ?? 1,
  }
  return new SeekerPersonContextService({
    resolveActiveSubject: vi.fn(async () => subject),
  }).resolve(actor, 'care_coordination')
}

function snapshot(overrides: Partial<HealthVaultSnapshot> = {}): HealthVaultSnapshot {
  const documentId = 'document-1'
  const versionId = 'version-1'
  const extractionId = 'extraction-1'
  const findingId = 'finding-1'
  return {
    documents: [
      {
        id: documentId,
        documentType: 'report',
        title: 'Synthetic report',
        documentDate: '2026-11-05',
        extractionStatus: 'completed',
        verificationStatus: 'verified',
      },
    ],
    versions: [
      {
        id: versionId,
        documentId,
        versionNumber: 1,
        sha256: 'a'.repeat(64),
        mimeType: 'application/pdf',
        byteSize: 42,
        scanStatus: 'clean',
        scannedAt: '2026-11-05T00:00:00.000Z',
      },
    ],
    pages: [
      {
        id: 'page-1',
        documentId,
        versionId,
        pageNumber: 1,
        pageSha256: 'b'.repeat(64),
      },
    ],
    extractions: [
      {
        id: extractionId,
        documentId,
        versionId,
        extractorName: 'synthetic-ocr',
        extractorVersion: '1.0',
        status: 'completed',
        subjectMatchStatus: 'matched',
        pageCount: 1,
        createdAt: '2026-11-05T00:01:00.000Z',
      },
    ],
    findings: [
      {
        id: findingId,
        documentId,
        versionId,
        extractionId,
        findingType: 'value',
        label: 'Synthetic value',
        valueText: '7.1',
        valueNumeric: 7.1,
        unit: 'mg/dL',
        printedRange: '4-9',
        flag: null,
        sourcePage: 1,
        sourceLocator: { kind: 'text-range', start: 10, end: 13 },
        superseded: true,
      },
    ],
    corrections: [
      {
        id: 'correction-1',
        findingId,
        correctedLabel: 'Corrected synthetic value',
        correctedValueText: '7.0',
        correctedValueNumeric: 7,
        correctedUnit: 'mg/dL',
        correctedPrintedRange: '4-9',
        correctedFlag: null,
        reason: 'Synthetic confirmation',
        createdAt: '2026-11-05T00:02:00.000Z',
      },
    ],
    ...overrides,
  }
}

function processingEvidence(): HealthVaultProcessingEvidenceReader {
  return {
    requireEvidenceForExtraction: vi.fn(async (_authorization, { extractionId }) => ({
      scanExecutionId: 'safe-scan-execution',
      extractionExecutionId: 'completed-extraction-execution',
      extractionId,
      citations: [
        {
          pageNumber: 1,
          sourceLocator: { kind: 'text-range', start: 10, end: 13 },
        },
      ],
    })),
  }
}

describe('DocumentEvidenceContextService', () => {
  it('prepares only trusted, cited, clean and identity-matched evidence without a model call', async () => {
    const seeker = await context()
    const reader = { read: vi.fn(async () => snapshot()) }
    const prepared = await new DocumentEvidenceContextService(reader, processingEvidence()).prepare(seeker)

    expect(reader.read).toHaveBeenCalledWith(seeker.actor, seeker.personId)
    expect(prepared.personId).toBe(seeker.personId)
    expect(prepared.facts).toHaveLength(1)
    expect(prepared.facts[0]).toMatchObject({
      personId: seeker.personId,
      document: { id: 'document-1', version: { id: 'version-1', scanStatus: 'clean' } },
      extraction: { id: 'extraction-1', status: 'completed', subjectMatchStatus: 'matched' },
      source: { page: 1, locator: { kind: 'text-range' } },
      finding: {
        extracted: { valueText: '7.1' },
        correction: { state: 'corrected', valueText: '7.0' },
      },
      provenance: { kind: 'private_health_vault', findingId: 'finding-1' },
      consent: { purpose: 'care_coordination', status: 'active' },
    })
    expect(prepared.facts[0].review.state).toBe('reviewed')
    expect(prepared.safetyBoundary).toEqual({
      modelInvocation: false,
      diagnosis: false,
      medicationChange: false,
      privateObjectKey: false,
    })
  })

  it('withholds unsafe, rejected, unscanned, mismatched, incomplete, and uncited evidence', async () => {
    const seeker = await context()
    const unsafe = snapshot({
      documents: [
        ...snapshot().documents,
        {
          id: 'rejected-document',
          documentType: 'report',
          title: 'Rejected',
          documentDate: null,
          extractionStatus: 'failed',
          verificationStatus: 'rejected',
        },
      ],
      versions: [
        ...snapshot().versions,
        {
          ...snapshot().versions[0],
          id: 'pending-version',
          documentId: 'pending-document',
          scanStatus: 'pending_scan',
        },
      ],
      extractions: [
        ...snapshot().extractions,
        {
          ...snapshot().extractions[0],
          id: 'mismatch-extraction',
          versionId: 'pending-version',
          documentId: 'pending-document',
          subjectMatchStatus: 'possible_mismatch',
        },
      ],
    })
    unsafe.documents.push({
      id: 'pending-document',
      documentType: 'report',
      title: 'Pending',
      documentDate: null,
      extractionStatus: 'processing',
      verificationStatus: 'unverified',
    })

    const prepared = await new DocumentEvidenceContextService(
      { read: vi.fn(async () => unsafe) },
      processingEvidence(),
    ).prepare(seeker)
    expect(prepared.facts).toHaveLength(1)
    expect(prepared.withheld).toEqual(
      expect.arrayContaining([
        { documentId: 'rejected-document', reason: 'document_not_available' },
        { documentId: 'pending-document', reason: 'no_clean_version' },
      ]),
    )
  })

  it('does not fall back to an older clean version after the current version is rejected', async () => {
    const seeker = await context()
    const current = snapshot()
    current.versions.push({
      ...current.versions[0],
      id: 'rejected-current-version',
      versionNumber: 2,
      scanStatus: 'rejected',
      scannedAt: '2026-11-05T00:03:00.000Z',
    })
    const prepared = await new DocumentEvidenceContextService(
      { read: vi.fn(async () => current) },
      processingEvidence(),
    ).prepare(seeker)
    expect(prepared.facts).toEqual([])
    expect(prepared.withheld).toContainEqual({
      documentId: 'document-1',
      reason: 'no_clean_version',
    })
  })

  it('withholds a base-clean document until durable SAFE processing and an eligible review are both present', async () => {
    const seeker = await context()
    const noSafeProcessing: HealthVaultProcessingEvidenceReader = {
      requireEvidenceForExtraction: vi.fn(async () => {
        throw new Error('scan execution is not SAFE')
      }),
    }
    const processingBlocked = await new DocumentEvidenceContextService(
      { read: vi.fn(async () => snapshot()) },
      noSafeProcessing,
    ).prepare(seeker)
    expect(processingBlocked.facts).toEqual([])
    expect(processingBlocked.withheld).toContainEqual({
      documentId: 'document-1',
      reason: 'processing_not_safe',
    })

    const notReviewed = snapshot({
      documents: [
        {
          ...snapshot().documents[0],
          verificationStatus: 'unverified',
        },
      ],
    })
    const reviewBlocked = await new DocumentEvidenceContextService(
      { read: vi.fn(async () => notReviewed) },
      processingEvidence(),
    ).prepare(seeker)
    expect(reviewBlocked.facts).toEqual([])
    expect(reviewBlocked.withheld).toContainEqual({
      documentId: 'document-1',
      reason: 'review_not_eligible',
    })
  })

  it('rejects a forged context, missing caregiver report scope, and revoked-read failures before returning facts', async () => {
    const reader = { read: vi.fn(async () => snapshot()) }
    const service = new DocumentEvidenceContextService(reader, processingEvidence())
    await expect(
      service.prepare({
        accountId: randomUUID(),
        personId: randomUUID(),
      } as never),
    ).rejects.toBeInstanceOf(DocumentEvidenceContextError)
    expect(reader.read).not.toHaveBeenCalled()

    const caregiver = await context({
      relationship: 'caregiver',
      provenance: 'caregiver_grant',
      permittedScopes: ['VIEW_HEALTH_RECORDS'],
    })
    await expect(service.prepare(caregiver)).rejects.toMatchObject({
      name: 'DocumentEvidenceContextError',
    })

    const self = await context()
    const revoked = new DocumentEvidenceContextService(
      {
        read: vi.fn(async () => {
          throw new Error('current consent revoked by Health Vault authority')
        }),
      },
      processingEvidence(),
    )
    await expect(revoked.prepare(self)).rejects.toThrow('current consent revoked')
  })
})
