import type {
  HealthVaultFindingType,
  HealthVaultSnapshot,
  HealthVaultSourceLocator,
} from './document-vault';

export interface DocumentEvidenceCitation {
  documentId: string;
  versionId: string;
  extractionId: string;
  page: number;
  locator: HealthVaultSourceLocator;
}

export interface PreparedDocumentFinding {
  findingId: string;
  findingType: HealthVaultFindingType;
  label: string;
  /** Raw extractor output remains distinct from a later correction. */
  extracted: {
    valueText: string | null;
    valueNumeric: number | null;
    unit: string | null;
    printedRange: string | null;
    flag: string | null;
  };
  /** Present only when an append-only correction superseded the raw finding. */
  correction: {
    valueText: string | null;
    valueNumeric: number | null;
    unit: string | null;
    printedRange: string | null;
    flag: string | null;
  } | null;
  citation: DocumentEvidenceCitation;
}

export interface PreparedDocumentReview {
  documentId: string;
  state: 'ready_for_clinician_review' | 'awaiting_extraction' | 'identity_confirmation_required';
  documentTitle: string | null;
  findings: PreparedDocumentFinding[];
  /** Explicitly names evidence that has not been compared; absence is never normality. */
  notCompared: { findingId: string; reason: string }[];
  needsAttention: string[];
  consultationQuestions: string[];
  safetyBoundary: {
    diagnosis: false;
    medicationChange: false;
    source: 'private_document_evidence';
  };
}

function latestCompletedExtraction(snapshot: HealthVaultSnapshot, documentId: string) {
  return snapshot.extractions
    .filter(
      (extraction) =>
        extraction.documentId === documentId && extraction.status === 'completed'
    )
    .sort((left, right) =>
      left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id)
    )
    .at(-1);
}

/**
 * Deterministically prepares exact document evidence for clinician review.
 * It is deliberately not an interpreter: it never calls a model, makes a
 * diagnosis, compares an unavailable range, or gives medicine instructions.
 */
export function prepareDocumentReview(
  snapshot: HealthVaultSnapshot,
  documentId: string
): PreparedDocumentReview {
  const document = snapshot.documents.find((item) => item.id === documentId);
  if (!document) throw new Error('Document is outside this authorised snapshot');
  const extraction = latestCompletedExtraction(snapshot, documentId);
  const safetyBoundary = {
    diagnosis: false as const,
    medicationChange: false as const,
    source: 'private_document_evidence' as const,
  };
  if (!extraction)
    return {
      documentId,
      state: 'awaiting_extraction',
      documentTitle: document.title,
      findings: [],
      notCompared: [],
      needsAttention: [
        'This document has not completed evidence extraction. No result has been interpreted.',
      ],
      consultationQuestions: [
        'Ask your care team to review the original document once extraction and identity checks are complete.',
      ],
      safetyBoundary,
    };

  if (extraction.subjectMatchStatus === 'possible_mismatch')
    return {
      documentId,
      state: 'identity_confirmation_required',
      documentTitle: document.title,
      findings: [],
      notCompared: [],
      needsAttention: [
        'The extracted identity may not match this person. Evidence remains withheld until an authorised review confirms filing.',
      ],
      consultationQuestions: [
        'Can the document owner and filing destination be confirmed before discussing these results?',
      ],
      safetyBoundary,
    };

  const corrections = new Map(
    snapshot.corrections.map((correction) => [correction.findingId, correction])
  );
  const findings = snapshot.findings
    .filter((finding) => finding.documentId === documentId && finding.extractionId === extraction.id)
    .map((finding): PreparedDocumentFinding => {
      const correction = corrections.get(finding.id);
      return {
        findingId: finding.id,
        findingType: finding.findingType,
        label: correction?.correctedLabel ?? finding.label,
        extracted: {
          valueText: finding.valueText,
          valueNumeric: finding.valueNumeric,
          unit: finding.unit,
          printedRange: finding.printedRange,
          flag: finding.flag,
        },
        correction: correction
          ? {
              valueText: correction.correctedValueText,
              valueNumeric: correction.correctedValueNumeric,
              unit: correction.correctedUnit,
              printedRange: correction.correctedPrintedRange,
              flag: correction.correctedFlag,
            }
          : null,
        citation: {
          documentId: finding.documentId,
          versionId: finding.versionId,
          extractionId: finding.extractionId,
          page: finding.sourcePage,
          locator: finding.sourceLocator,
        },
      };
    });
  const notCompared = findings
    .filter(
      (finding) =>
        finding.findingType === 'value' &&
        (finding.correction?.printedRange ?? finding.extracted.printedRange) == null
    )
    .map((finding) => ({
      findingId: finding.findingId,
      reason: 'No printed reference range was extracted; this value was not compared.',
    }));
  const needsAttention = [
    ...(extraction.subjectMatchStatus === 'unassessed'
      ? ['Person identity has not been assessed against this document.']
      : []),
    ...findings
      .filter(
        (finding) =>
          finding.findingType === 'unreadable' ||
          finding.findingType === 'ambiguous_field'
      )
      .map((finding) => `${finding.label} needs review against the original source.`),
    ...notCompared.map((item) => item.reason),
  ];
  return {
    documentId,
    state: 'ready_for_clinician_review',
    documentTitle: document.title,
    findings,
    notCompared,
    needsAttention,
    consultationQuestions: [
      'Can you review the cited page and locator in the original document?',
      'How should these extracted values be interpreted in the person’s clinical context?',
      'Are any missing, unreadable, or unassessed fields important to clarify?',
    ],
    safetyBoundary,
  };
}
