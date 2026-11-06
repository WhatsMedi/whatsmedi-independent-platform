import { readFile } from 'node:fs/promises';
import path from 'node:path';

const evidenceRoot = 'docs/gates/gate-1/evidence-20260926/';
// Fixed public evidence allowlist. Never accept a filesystem path from a URL.
export const gateEvidence = {
  closure: {
    label: 'Gate 1 closure report',
    file: evidenceRoot + 'CLOSURE-REPORT.md',
  },
  verification: {
    label: 'Exact verification results',
    file: evidenceRoot + 'verification-summary.json',
  },
  targeted: {
    label: '232 targeted tests',
    file: evidenceRoot + 'continuation-targeted-final.log',
  },
  live: {
    label: 'Live Supabase E2E',
    file: evidenceRoot + 'composition-live-final.log',
  },
  persistence: {
    label: '24 PostgreSQL composition tests',
    file: evidenceRoot + 'composition-sql-final.log',
  },
  regression: {
    label: 'Full regression and remaining Gate 2 failure',
    file: evidenceRoot + 'continuation-full-tests.log',
  },
  typecheck: {
    label: 'Typecheck',
    file: evidenceRoot + 'continuation-typecheck.log',
  },
  build: {
    label: 'Production build',
    file: evidenceRoot + 'continuation-build.log',
  },
} as const;

// Current proof is intentionally separate from the sealed 26 September
// historical closure bundle. It records only reproducible local results and
// cannot convert an incomplete hosted acceptance into a Gate 1 closure.
const gate1CurrentRoot = 'docs/gates/gate-1/current-20261104/';
export const gate1CurrentPublicEvidence = {
  'gate1-current-verification': {
    label: 'Gate 1 current local verification record',
    file: gate1CurrentRoot + 'verification.json',
  },
  'gate1-current-typecheck': {
    label: 'Gate 1 current typecheck',
    file: gate1CurrentRoot + 'typecheck.log',
  },
  'gate1-current-targeted': {
    label: 'Gate 1 current bounded composition',
    file: gate1CurrentRoot + 'targeted.json',
  },
  'gate1-current-local-db': {
    label: 'Gate 1 current durable local database integration',
    file: gate1CurrentRoot + 'local-db.json',
  },
  'gate1-current-build': {
    label: 'Gate 1 current production build',
    file: gate1CurrentRoot + 'build.log',
  },
  'gate1-current-regression': {
    label: 'Gate 1 current offline regression',
    file: gate1CurrentRoot + 'regression.json',
  },
  'gate1-current-independence': {
    label: 'Gate 1 current runtime independence',
    file: gate1CurrentRoot + 'independence.log',
  },
} as const;
// This artifact embeds immutable machine stdout, including retired synthetic
// identifiers. It is accepted by the server evaluator but intentionally is
// not exposed through the public evidence endpoint.
export const gate1CurrentEvidence = {
  ...gate1CurrentPublicEvidence,
  'gate1-current-hosted-certification': {
    label: 'Gate 1 hosted synthetic certification (restricted)',
    file:
      gate1CurrentRoot +
      'hosted-gate5-G5CERT-20261104114446-0551e12e.json',
  },
} as const;

export type EvidenceId = keyof typeof gateEvidence;
export const gate2Evidence = {
  'gate2-closure': {
    label: 'Gate 2 closure report',
    file: 'docs/gates/gate-2/evidence-20260926/GATE-2-CLOSURE-REPORT.md',
  },
  'gate2-batch2d': {
    label: 'Gate 2 Batch 2D integrated closure',
    file: 'docs/gates/gate-2/evidence-20260926/BATCH-2D-REPORT.md',
  },
  'gate2-progress': {
    label: 'Gate 2 living capability progress',
    file: 'docs/gates/gate-2/evidence-20260926/GATE-2-PROGRESS.md',
  },
  'gate2-batch2': {
    label: 'WhatsMedi One and operational spines checkpoint',
    file: 'docs/gates/gate-2/evidence-20260926/BATCH-2-REPORT.md',
  },
  'gate2-focused': {
    label: 'Gate 2 focused database and authorization tests',
    file: 'docs/gates/gate-2/evidence-20260926/batch2-focused-tests.log',
  },
  'gate2-batch1': {
    label: 'Gate 2 Batch 1 architecture and capability matrix',
    file: 'docs/gates/gate-2/evidence-20260926/BATCH-1-REPORT.md',
  },
  'gate2-fixture': {
    label: 'Baseline blocker repair: 4 tests passed',
    file: 'docs/gates/gate-2/evidence-20260926/baseline-blocker-repair-final.log',
  },
} as const;
export const gate2NonBlockingDebt =
  'Post-closure non-blocking follow-up debt remains and is not proven: PARTIAL person search/update, live conversation delivery, sales pipeline versus journey state, communication delivery, and real SMS/OTP signup; MISSING family/caregiver and automated reminders.';
const closureRoot = 'docs/gates/gate-3/closure-20260927/';
export const gate3ClosureEvidence = {
  'gate3-closure': {
    label: 'Gate 3 closure report',
    file: closureRoot + 'CLOSURE-REPORT.md',
  },
  'gate3-certificate': {
    label: 'Gate 3 verified closure certificate',
    file: closureRoot + 'certificate.json',
  },
  'gate3-hosted-final': {
    label: 'Hosted certification and harness recovery',
    file: closureRoot + 'hosted-verification.json',
  },
  'gate3-history-final': {
    label: 'Verified migration history',
    file: 'docs/gates/gate-3/hosted-certification-20260927/history-verification.json',
  },
  'gate3-migration-final': {
    label: 'Verified schema and narrow privilege hardening',
    file: 'docs/gates/gate-3/hosted-certification-20260927/migration-verified.json',
  },
  'gate3-cleanup-final': {
    label: 'Scoped cleanup and unrelated-data fingerprints',
    file: 'docs/gates/gate-3/hosted-certification-20260927/cleanup-verification.json',
  },
  'gate3-security-final': {
    label: 'Credential, consent and privilege read-back',
    file: 'docs/gates/gate-3/hosted-certification-20260927/final-hosted-check.json',
  },
  'gate3-tests-final': {
    label: 'Final Gate 1–3 and Control Room regression',
    file: closureRoot + 'regression.log',
  },
  'gate3-typecheck-final': {
    label: 'Final typecheck',
    file: closureRoot + 'typecheck.log',
  },
  'gate3-build-final': {
    label: 'Final production build',
    file: closureRoot + 'build.log',
  },
} as const;
export const gate4Evidence = {
  'gate4-reconciliation': {
    label: 'Gate 4 current reconciliation and remaining proof gaps',
    file: 'docs/gates/gate-4/reconciliation-20261003/REPORT.md',
  },
  'gate4-progress': {
    label: 'Gate 4 current execution state',
    file: 'docs/gates/gate-4/PROGRESS.json',
  },
  'gate4-slice': {
    label: 'Gate 4 canonical vertical slice',
    file: 'docs/gates/gate-4/VERTICAL-SLICE.md',
  },
} as const;
const nextClosureRoot = 'docs/gates/gate-4/next-closure-20261003/';
export const gate4ClosureEvidence = {
  'gate4-certificate': {
    label: 'Gate 4 sealed closure certificate',
    file: nextClosureRoot + 'certificate.json',
  },
  'gate4-composed': {
    label: 'Independent composed contract read-back',
    file: nextClosureRoot + 'composed-readback.json',
  },
  'gate4-new-checks': {
    label: 'Composed positive and negative checks',
    file: nextClosureRoot + 'attempt1-result.json',
  },
  'gate4-readback-checks': {
    label: 'Final independent read-back and failure re-evaluation',
    file: nextClosureRoot + 'resume-result.json',
  },
  'gate4-cleanup': {
    label: 'Fresh cleanup and integrity verification',
    file: nextClosureRoot + 'cleanup-verification.json',
  },
  'gate4-atomicity': {
    label: 'Preserved hosted atomic rollback',
    file: 'docs/gates/gate-4/reconciliation-20261003/final-atomicity-result.json',
  },
  'gate4-regression': {
    label: 'Final full offline regression',
    file: nextClosureRoot + 'regression.log',
  },
  'gate4-focused': {
    label: 'Final focused composed tests',
    file: nextClosureRoot + 'targeted.log',
  },
  'gate4-typecheck': {
    label: 'Final typecheck',
    file: nextClosureRoot + 'typecheck.log',
  },
  'gate4-build': {
    label: 'Final production build',
    file: nextClosureRoot + 'build.log',
  },
} as const;
export const gate6Evidence = {
  'gate6-contract': {
    label: 'Gate 6 acceptance contract',
    file: 'docs/gates/gate-6/ACCEPTANCE.md',
  },
  'gate6-verification': {
    label: 'Gate 6 executable verification record',
    file: 'docs/gates/gate-6/verification.json',
  },
  'gate6-hosted': {
    label: 'Gate 6 hosted Supabase boundary certification',
    file: 'docs/gates/gate-6/h6-hosted-evidence.json',
  },
} as const;
export const publicGateEvidence = {
  ...gate1CurrentPublicEvidence,
  ...gate6Evidence,
  ...gate4ClosureEvidence,
  ...gate4Evidence,
  ...gate3ClosureEvidence,
  ...gateEvidence,
  ...gate2Evidence,
  'gate3-summary': {
    label: 'Gate 3 recorded verification',
    file: 'docs/gates/gate-3/evidence-20260927/verification-summary.json',
  },
  'gate3-tests': {
    label: 'Gate 3 focused regression',
    file: 'docs/gates/gate-3/evidence-20260927/regression-tests.log',
  },
  'gate3-build': {
    label: 'Gate 3 production build',
    file: 'docs/gates/gate-3/evidence-20260927/build-final.log',
  },
  'gate3-typecheck': {
    label: 'Gate 3 typecheck',
    file: 'docs/gates/gate-3/evidence-20260927/typecheck.log',
  },
  'gate3-report': {
    label: 'Gate 3 continuation',
    file: 'docs/gates/gate-3/CONTINUATION-REPORT.md',
  },
  'gate3-audit': {
    label: 'Gate 3 pre-live audit qualification',
    file: 'docs/gates/gate-3/control-room-pre-live-audit.json',
  },
};
export type PublicEvidenceId = keyof typeof publicGateEvidence;
export const readPublicGateEvidence = (id: PublicEvidenceId) =>
  readFile(
    path.join(
      process.cwd(),
      'docs/gates',
      publicGateEvidence[id].file.replace(/^docs\/gates\//, '')
    ),
    'utf8'
  );
export const readGateEvidence = (id: EvidenceId) =>
  readFile(
    path.join(
      process.cwd(),
      'docs/gates',
      gateEvidence[id].file.replace(/^docs\/gates\//, '')
    ),
    'utf8'
  );
