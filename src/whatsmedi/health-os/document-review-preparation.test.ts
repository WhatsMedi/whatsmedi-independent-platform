import { describe, expect, it } from 'vitest';
import {
  prepareDocumentReview,
  type PreparedDocumentReview,
} from './document-review-preparation';
import type { HealthVaultSnapshot } from './document-vault';

const snapshot = (subjectMatchStatus: 'matched' | 'possible_mismatch' | 'unassessed' = 'matched'): HealthVaultSnapshot => ({
  documents: [
    {
      id: 'document-1',
      documentType: 'report',
      title: 'SYNTHETIC report',
      documentDate: '2026-11-05',
      extractionStatus: 'completed',
      verificationStatus: 'unverified',
    },
  ],
  versions: [
    {
      id: 'version-1',
      documentId: 'document-1',
      versionNumber: 1,
      sha256: 'a'.repeat(64),
      mimeType: 'application/pdf',
      byteSize: 100,
      scanStatus: 'clean',
      scannedAt: '2026-11-05T00:00:00.000Z',
    },
  ],
  pages: [
    { id: 'page-1', documentId: 'document-1', versionId: 'version-1', pageNumber: 1, pageSha256: null },
  ],
  extractions: [
    {
      id: 'extraction-1',
      documentId: 'document-1',
      versionId: 'version-1',
      extractorName: 'synthetic-local-ocr',
      extractorVersion: '1.0',
      status: 'completed',
      subjectMatchStatus,
      pageCount: 1,
      createdAt: '2026-11-05T00:00:00.000Z',
    },
  ],
  findings: [
    {
      id: 'finding-1',
      documentId: 'document-1',
      versionId: 'version-1',
      extractionId: 'extraction-1',
      findingType: 'value',
      label: 'SYNTHETIC haemoglobin',
      valueText: null,
      valueNumeric: 11.5,
      unit: 'g/dL',
      printedRange: null,
      flag: null,
      sourcePage: 1,
      sourceLocator: { kind: 'text-range', start: 120, end: 154 },
      superseded: true,
    },
    {
      id: 'finding-2',
      documentId: 'document-1',
      versionId: 'version-1',
      extractionId: 'extraction-1',
      findingType: 'unreadable',
      label: 'SYNTHETIC handwritten note',
      valueText: null,
      valueNumeric: null,
      unit: null,
      printedRange: null,
      flag: null,
      sourcePage: 1,
      sourceLocator: { kind: 'region', x: 1, y: 2, width: 3, height: 4 },
      superseded: false,
    },
  ],
  corrections: [
    {
      id: 'correction-1',
      findingId: 'finding-1',
      correctedLabel: 'SYNTHETIC haemoglobin',
      correctedValueText: null,
      correctedValueNumeric: 12.5,
      correctedUnit: 'g/dL',
      correctedPrintedRange: null,
      correctedFlag: null,
      reason: 'Synthetic review correction',
      createdAt: '2026-11-05T00:01:00.000Z',
    },
  ],
});

describe('prepareDocumentReview', () => {
  it('keeps original extraction, correction and exact source citation distinct without calling a value normal', () => {
    const prepared = prepareDocumentReview(snapshot(), 'document-1');
    expect(prepared).toMatchObject<Partial<PreparedDocumentReview>>({
      state: 'ready_for_clinician_review',
      safetyBoundary: {
        diagnosis: false,
        medicationChange: false,
        source: 'private_document_evidence',
      },
      findings: expect.arrayContaining([
        expect.objectContaining({
          findingId: 'finding-1',
          extracted: expect.objectContaining({ valueNumeric: 11.5 }),
          correction: expect.objectContaining({ valueNumeric: 12.5 }),
          citation: {
            documentId: 'document-1',
            versionId: 'version-1',
            extractionId: 'extraction-1',
            page: 1,
            locator: { kind: 'text-range', start: 120, end: 154 },
          },
        }),
      ]),
    });
    expect(prepared.notCompared).toEqual([
      {
        findingId: 'finding-1',
        reason: 'No printed reference range was extracted; this value was not compared.',
      },
    ]);
    expect(prepared.needsAttention).toEqual(
      expect.arrayContaining([
        'SYNTHETIC handwritten note needs review against the original source.',
      ])
    );
    expect([...prepared.needsAttention, ...prepared.consultationQuestions]).not.toEqual(
      expect.arrayContaining([expect.stringMatching(/\bnormal\b/i)])
    );
  });

  it('withholds extracted values when the document may belong to another person', () => {
    const prepared = prepareDocumentReview(snapshot('possible_mismatch'), 'document-1');
    expect(prepared).toMatchObject({
      state: 'identity_confirmation_required',
      findings: [],
    });
    expect(prepared.needsAttention[0]).toMatch(/may not match/i);
  });

  it('does not treat a missing extraction as an empty or reassuring report', () => {
    const incomplete = snapshot();
    incomplete.extractions = [];
    const prepared = prepareDocumentReview(incomplete, 'document-1');
    expect(prepared).toMatchObject({ state: 'awaiting_extraction', findings: [] });
    expect(prepared.needsAttention[0]).toMatch(/not completed/i);
  });
});
