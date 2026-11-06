import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import certificates from './historical-closures.json';
import hashes from './gate1-evidence-hashes.json';
import {
  gate1CurrentEvidence,
  gateEvidence,
  gate2Evidence,
  gate2NonBlockingDebt,
} from './evidence';
import { gate3ClosureEvidence } from './evidence';
import { gate4Evidence, gate4ClosureEvidence, gate6Evidence } from './evidence';
import { applyGate4Closure } from './gate4-closure';
import { applyGate3Closure } from './gate3-closure';
import { applyGate1CurrentEvidence } from './gate1-current';
export {
  publicGateEvidence,
  readPublicGateEvidence,
  readGateEvidence,
} from './evidence';
export type { EvidenceId, PublicEvidenceId } from './evidence';
export type GateState =
  | 'NOT_STARTED'
  | 'IN_PROGRESS'
  | 'BLOCKED'
  | 'READY_FOR_CERTIFICATION'
  | 'CLOSED'
  | 'REGRESSION_DETECTED';
export type Freshness = 'CURRENT' | 'STALE' | 'UNKNOWN';
export type Check = {
  label: string;
  status: 'PASS' | 'FAIL' | 'PENDING' | 'UNKNOWN';
  source: string;
  path: string;
  timestamp: string | null;
  freshness: Freshness;
  result: string;
};
export type Gate = {
  number: number;
  title: string;
  /** Historical programme contract; it is not a current gate certification. */
  programme: {
    title: string;
    acceptanceScope: string;
    appliesTo: 'ALL_HEALTHCARE_PROVIDERS';
  };
  /**
   * Scope of the evidence represented by this registry row. `null` is
   * deliberate: no provider-category workflow may be implied from shared
   * platform checks or a historical closure.
   */
  workflowAttribution: {
    testedProviderCategory: string | null;
    resultScope: 'SHARED_PLATFORM' | 'CATEGORY_SPECIFIC';
  };
  state: GateState;
  closureState: 'CLOSED' | 'OPEN';
  closedOn: string | null;
  detail: string;
  implementation: string;
  acceptance: { proven: number; total: number; reported: number } | null;
  blockers: string[];
  checks: Check[];
  evidence: { label: string; href: string; available: boolean }[];
  checkedAt: string;
  evidenceAt: string | null;
  verifiedAt: string | null;
  freshness: Freshness;
  nextAction: string;
  locked: boolean;
  warning: string | null;
  phase: string;
};
export type EvidenceFile = { text: string; timestamp: string };
export type Reader = (file: string) => Promise<EvidenceFile>;
const root = 'docs/gates/gate-3/evidence-20260927/';
export const gate3Sources = {
  summary: root + 'verification-summary.json',
  tests: root + 'regression-tests.log',
  build: root + 'build-final.log',
  typecheck: root + 'typecheck.log',
  report: 'docs/gates/gate-3/CONTINUATION-REPORT.md',
  audit: 'docs/gates/gate-3/control-room-pre-live-audit.json',
};
// Original G1–G8 contracts. Current acceptance remains evidence-driven below.
const gateDefinitions = [
  {
    shortTitle: 'Architecture, Contracts & Core Intelligence',
    title: 'Architecture, Foundations and Contracts',
    acceptanceScope:
      'Verify domain ownership, versioned API and event contracts, tenant isolation, and migration controls.',
  },
  {
    shortTitle: 'CRM + Patient Journey E2E',
    title: 'CRM, Identity, Provider Onboarding and Patient Journeys',
    acceptanceScope:
      'Verify identity, consent, isolated provider onboarding, conversation routing, and patient journey handoffs.',
  },
  {
    shortTitle: 'Health OS Operational Layer',
    title: 'WhatsMedi Health OS and Health Orbit™',
    acceptanceScope:
      'Verify healthcare identity, family permissions, longitudinal context, provenance, and revocation.',
  },
  {
    shortTitle: 'MedCareGPT → Agent → Action → Provider E2E',
    title: 'MedCareGPT™, WhatsMedi Next™, AI Workforce and Governed Action',
    acceptanceScope:
      'Verify intent routing, model safety, scoped tool permissions, independent approvals, and auditable actions.',
  },
  {
    shortTitle: 'Real Healthcare Supply / Provider Network',
    title: 'CareNetwork™, Provider Infrastructure and Healthcare Commerce',
    acceptanceScope:
      'Verify provider eligibility, service routing, fulfilment, and reconciliation for each supported provider category.',
  },
  {
    shortTitle: 'Security / Privacy / Clinical Safety',
    title: 'Security, Privacy, Clinical Safety and Audit',
    acceptanceScope:
      'Verify access controls, clinical escalation, privacy protections, webhook security, audit, and incident response.',
  },
  {
    shortTitle: 'Deployment / Reliability / Scale',
    title: 'Production, Reliability, Operations and Scale',
    acceptanceScope:
      'Verify deployment reproducibility, readiness, dependency failure, restart recovery, scale, and hosted HTTPS readback.',
  },
  {
    shortTitle: 'Controlled Real-User Pilot',
    title: 'Controlled Real-User Pilot, Acceptance and Scale',
    acceptanceScope:
      'Obtain controlled pilot evidence for real users, verified providers, service outcomes, operational exceptions, and sign-off.',
  },
];
export const FRESHNESS_MS = 72 * 60 * 60 * 1000;
export const readEvidenceFile: Reader = async (file) => {
  if (!file.startsWith('docs/gates/') || file.includes('..'))
    throw new Error('Outside evidence root');
  const filename = path.join(
    process.cwd(),
    'docs/gates',
    file.slice('docs/gates/'.length)
  );
  const [text, info] = await Promise.all([
    readFile(filename, 'utf8'),
    stat(filename),
  ]);
  return { text, timestamp: info.mtime.toISOString() };
};
function parse(text: string | undefined): Record<string, unknown> {
  try {
    return JSON.parse((text ?? '').replace(/^\uFEFF/, ''));
  } catch {
    return {};
  }
}
function freshness(timestamp: string | null, now: number): Freshness {
  const t = Date.parse(timestamp ?? '');
  return !Number.isFinite(t) || t > now + 60000
    ? 'UNKNOWN'
    : now - t > FRESHNESS_MS
      ? 'STALE'
      : 'CURRENT';
}
export { summarizeGates } from './gate-summary';
export function enforceSequence(gates: Gate[]): Gate[] {
  return gates.map((gate, index) => {
    // Gate 6 is allowed to begin after Gate 5's software slice is certified.
    // Gate 5 remains OPEN until the independent real-provider pilot passes.
    const gate5TechnicallyCertified =
      index === 5 &&
      gates[4]?.state === 'IN_PROGRESS' &&
      gates[4]?.closureState === 'OPEN' &&
      gates[4]?.phase === 'TECHNICALLY CERTIFIED — REAL-WORLD PILOT PENDING';
    const locked =
      index >= 6 ||
      (index === 5 && !gate5TechnicallyCertified) ||
      (index === 3 && gate.state === 'NOT_STARTED') ||
      (index > 0 &&
        gates
          .slice(0, index)
          .some((g, priorIndex) =>
            priorIndex === 4 && gate5TechnicallyCertified
              ? false
              : g.closureState !== 'CLOSED' || g.warning !== null
          ));
    if (locked && gate.state !== 'NOT_STARTED')
      return {
        ...gate,
        locked,
        state: 'REGRESSION_DETECTED',
        warning:
          'Unauthorized sequence: preceding gate is open or has unverified/regressed evidence.',
      };
    return { ...gate, locked };
  });
}
export async function getBuildGates(
  read: Reader = readEvidenceFile,
  now = new Date()
): Promise<Gate[]> {
  const paths = [
    ...Object.values(gateEvidence).map((e) => e.file),
    ...Object.values(gate1CurrentEvidence).map((e) => e.file),
    ...Object.values(gate2Evidence).map((e) => e.file),
    ...Object.values(gate3Sources),
    ...Object.values(gate3ClosureEvidence).map((e) => e.file),
    ...Object.values(gate4Evidence).map((e) => e.file),
    ...Object.values(gate4ClosureEvidence).map((e) => e.file),
    'docs/gates/gate-5/PROGRESS.json',
    ...Object.values(gate6Evidence).map((e) => e.file),
  ];
  const loaded = await Promise.all(
    paths.map(async (file) => {
      try {
        return [file, await read(file)] as const;
      } catch {
        return [file, null] as const;
      }
    })
  );
  const files = new Map(loaded);
  const checkedAt = now.toISOString();
  const gates: Gate[] = gateDefinitions.map((definition, index) => ({
    number: index + 1,
    title: definition.shortTitle,
    programme: {
      title: definition.title,
      acceptanceScope: definition.acceptanceScope,
      appliesTo: 'ALL_HEALTHCARE_PROVIDERS',
    },
    workflowAttribution: {
      testedProviderCategory: null,
      resultScope: 'SHARED_PLATFORM',
    },
    state: 'NOT_STARTED',
    closureState: 'OPEN',
    closedOn: null,
    detail:
      'No active gate evidence registered. Code existence cannot certify closure.',
    implementation: 'UNKNOWN — no implementation evidence registered',
    acceptance: null,
    blockers: [],
    checks: [],
    evidence: [],
    checkedAt,
    evidenceAt: null,
    verifiedAt: null,
    freshness: 'UNKNOWN',
    nextAction:
      index === 0
        ? 'Restore explicit closure evidence'
        : `Await Gate ${index} closure`,
    locked: index > 0,
    warning: null,
    phase: 'NOT STARTED',
  }));
  const check = (
    label: string,
    file: string,
    pass: boolean,
    fail = false
  ): Check => {
    const entry = files.get(file);
    const fresh = freshness(entry?.timestamp ?? null, now.getTime());
    return {
      label,
      status:
        fresh !== 'CURRENT' || !entry
          ? 'UNKNOWN'
          : fail
            ? 'FAIL'
            : pass
              ? 'PASS'
              : 'UNKNOWN',
      source: 'FILESYSTEM / RECORDED RESULT',
      path: file,
      timestamp: entry?.timestamp ?? null,
      freshness: fresh,
      result: !entry
        ? 'Evidence unavailable'
        : fresh !== 'CURRENT'
          ? 'Evidence stale or timestamp unknown; not a current PASS'
          : fail
            ? 'Recorded failure detected'
            : pass
              ? 'Recorded successful result parsed; refresh does not execute tests'
              : 'Result not proven',
    };
  };
  const pending = (label: string): Check => ({
    label,
    status: files.get(gate3Sources.audit) ? 'PENDING' : 'UNKNOWN',
    source: 'EVIDENCE FILE',
    path: gate3Sources.audit,
    timestamp: files.get(gate3Sources.audit)?.timestamp ?? null,
    freshness: freshness(
      files.get(gate3Sources.audit)?.timestamp ?? null,
      now.getTime()
    ),
    result: 'No accepted hosted certification evidence registered',
  });
  for (const cert of certificates) {
    const gate = gates[cert.gate - 1],
      closure = files.get(cert.file);
    const intact = Boolean(
      closure &&
      createHash('sha256').update(closure.text).digest('hex') === cert.sha256
    );
    const bundleIntact =
      cert.gate !== 1 ||
      Object.entries(gateEvidence).every(([id, e]) => {
        const f = files.get(e.file);
        return (
          f &&
          createHash('sha256').update(f.text).digest('hex') ===
            hashes[id as keyof typeof hashes]
        );
      });
    gate.closureState = 'CLOSED';
    gate.closedOn = cert.date;
    gate.state = intact && bundleIntact ? 'CLOSED' : 'REGRESSION_DETECTED';
    gate.warning =
      intact && bundleIntact
        ? null
        : 'Historical closure preserved; closure evidence integrity is UNKNOWN or changed.';
    gate.detail =
      cert.gate === 2
        ? `Historical explicit closure: 26 September 2026. 29 proven of 36 (81% recorded capability coverage). ${gate2NonBlockingDebt}`
        : 'Historical explicit closure: 26 September 2026. Original eight-file hashes checked on every refresh.';
    gate.implementation =
      'Historical closure package; no current implementation percentage claimed';
    gate.phase = 'HISTORICALLY CLOSED';
    gate.nextAction = 'Monitor regressions without erasing historical closure';
    gate.checks = [
      check(
        'Closure evidence integrity',
        cert.file,
        intact && bundleIntact,
        Boolean(closure) && (!intact || !bundleIntact)
      ),
    ];
    gate.evidence = Object.entries(
      cert.gate === 1 ? gateEvidence : gate2Evidence
    ).map(([id, e]) => ({
      label: e.label,
      href: `/api/build-gates/evidence?id=${id}`,
      available: Boolean(files.get(e.file)),
    }));
    gate.evidenceAt = closure?.timestamp ?? null;
    gate.freshness = freshness(gate.evidenceAt, now.getTime());
  }
  const gate = gates[2],
    summary = parse(files.get(gate3Sources.summary)?.text),
    audit = parse(files.get(gate3Sources.audit)?.text),
    log = files.get(gate3Sources.tests)?.text ?? '',
    build = files.get(gate3Sources.build)?.text ?? '',
    report = files.get(gate3Sources.report)?.text ?? '';
  const active = Boolean(report.trim() || Object.keys(summary).length);
  gate.state = active ? 'IN_PROGRESS' : 'NOT_STARTED';
  gate.phase = active ? 'PRE-LIVE CERTIFICATION' : 'UNKNOWN';
  gate.implementation = active
    ? 'Health OS implementation recorded: six domains, repository, API and patient subpage. Completion percentage not inferred.'
    : 'UNKNOWN';
  const passed = /Tests\s+(\d+) passed \((\d+)\)/.exec(log);
  const expected = [
    summary.gate1TestsPassed,
    summary.gate2TestsPassed,
    summary.gate3TestsPassed,
  ];
  const testPass =
    Boolean(
      passed &&
      expected.every((n) => typeof n === 'number' && n > 0) &&
      Number(passed[1]) ===
        expected.reduce<number>((sum, n) => sum + Number(n), 0) &&
      passed[1] === passed[2]
    ) &&
    summary.failed === 0 &&
    summary.skipped === 0;
  const testFail =
    /Tests[^\r\n]*[1-9]\d* failed/.test(log) ||
    (typeof summary.failed === 'number' && summary.failed > 0);
  gate.checks = [
    check(
      'Typecheck',
      gate3Sources.typecheck,
      summary.typecheckExit === 0 &&
        Boolean(
          files.get(gate3Sources.typecheck)?.text.includes('tsc --noEmit')
        ),
      (summary.typecheckExit !== undefined && summary.typecheckExit !== 0) ||
        /error TS\d+/.test(files.get(gate3Sources.typecheck)?.text ?? '')
    ),
    check(
      'Production build',
      gate3Sources.build,
      summary.buildExit === 0 &&
        build.includes('Compiled successfully') &&
        build.includes('Finalizing page optimization'),
      (summary.buildExit !== undefined && summary.buildExit !== 0) ||
        /Build failed|Failed to compile|Error occurred prerendering/.test(build)
    ),
    check(
      'Targeted tests',
      gate3Sources.tests,
      testPass &&
        typeof summary.gate3TestsPassed === 'number' &&
        summary.gate3TestsPassed > 0,
      testFail
    ),
    check('Integration / E2E (local)', gate3Sources.tests, testPass, testFail),
    check(
      'Local DB / reopen',
      gate3Sources.tests,
      testPass && log.includes('replays after database restart'),
      testFail
    ),
    check(
      'Regression (focused Gate 1–3)',
      gate3Sources.tests,
      testPass,
      testFail
    ),
    pending('Live migration'),
    pending('Hosted DB'),
    pending('Live read-back'),
    pending('Hosted E2E / concurrency'),
    pending('Final closure'),
  ];
  if (
    freshness(
      files.get(gate3Sources.summary)?.timestamp ?? null,
      now.getTime()
    ) !== 'CURRENT'
  )
    gate.checks = gate.checks.map((c) =>
      c.status === 'PASS'
        ? {
            ...c,
            status: 'UNKNOWN',
            result: 'Supporting result summary missing or stale',
          }
        : c
    );
  const allLocal = gate.checks.slice(0, 6).every((c) => c.status === 'PASS');
  const accepted = Array.isArray(audit.acceptedLocalCriteria)
    ? audit.acceptedLocalCriteria.filter(
        (x) => typeof x === 'string' && /^[A-M]$/.test(x)
      )
    : [];
  gate.acceptance =
    report.includes('26-check') &&
    audit.totalCriteria === 26 &&
    allLocal &&
    freshness(
      files.get(gate3Sources.audit)?.timestamp ?? null,
      now.getTime()
    ) === 'CURRENT'
      ? { proven: new Set(accepted).size, total: 26, reported: 13 }
      : null;
  gate.blockers = Array.isArray(audit.blockers)
    ? audit.blockers.filter((b): b is string => typeof b === 'string')
    : ['Pre-live audit unavailable; certification UNKNOWN'];
  gate.detail =
    'Local evidence is not hosted acceptance. The recorded 13/26 baseline is qualified by the pre-live audit: observation-value read-back is not proven. No live migration is certified.';
  gate.nextAction = 'Pre-live migration safety certification';
  gate.evidenceAt =
    files.get(gate3Sources.audit)?.timestamp ??
    files.get(gate3Sources.report)?.timestamp ??
    null;
  // File modification time is freshness metadata, not an execution timestamp.
  gate.verifiedAt =
    allLocal &&
    typeof summary.verifiedAt === 'string' &&
    Number.isFinite(Date.parse(summary.verifiedAt))
      ? summary.verifiedAt
      : null;
  gate.freshness = freshness(
    files.get(gate3Sources.tests)?.timestamp ?? null,
    now.getTime()
  );
  gate.evidence = Object.entries(gate3Sources).map(([id, file]) => ({
    label: `Gate 3 ${id}`,
    href: `/api/build-gates/evidence?id=gate3-${id}`,
    available: Boolean(files.get(file)),
  }));
  if (
    testFail &&
    freshness(
      files.get(gate3Sources.tests)?.timestamp ?? null,
      now.getTime()
    ) === 'CURRENT'
  )
    for (const historical of gates.slice(0, 2)) {
      historical.state = 'REGRESSION_DETECTED';
      historical.warning =
        'CLOSED + REGRESSION WARNING: focused Gate 1–3 run failed; attribution requires review.';
    }
  for (const other of gates.filter((g) => g.number !== 3))
    for (const label of [
      'Typecheck',
      'Targeted tests',
      'Integration / E2E',
      'Production build',
      'Local DB',
      'Hosted DB',
      'Live read-back',
      'Regression',
    ])
      other.checks.push({
        label,
        status: 'UNKNOWN',
        source: 'DERIVED STATE',
        path: other.number <= 2 ? certificates[other.number - 1].file : '',
        timestamp: null,
        freshness: 'UNKNOWN',
        result:
          'No current result parsed for this gate; historical closure is separate',
      });
  applyGate1CurrentEvidence(gates[0], files, now);
  applyGate3Closure(gates[2], files, now);
  const gate4Progress = parse(
    files.get(gate4Evidence['gate4-progress'].file)?.text
  );
  if (
    ['LOCAL_AND_READ_ONLY_HOSTED', 'HOSTED_EXECUTION_APPROVED'].includes(
      String(gate4Progress.authorization)
    ) &&
    gate4Progress.state === 'IN_PROGRESS'
  ) {
    if (gates[2].state === 'CLOSED')
      gates[2].nextAction =
        'Preserve Gate 3 closure; Gate 4 local implementation is authorized';
    Object.assign(gates[3], {
      state: 'IN_PROGRESS',
      phase:
        gate4Progress.hostedMutationAuthorized === true
          ? 'HOSTED CERTIFICATION INCOMPLETE'
          : 'LOCAL IMPLEMENTATION / HOSTED APPROVAL REQUIRED',
      implementation:
        'Signed appointment coordination through existing canonical routing, execution and CRM contracts',
      detail:
        gate4Progress.hostedMutationAuthorized === true
          ? 'Approved migration applied. Partial hosted checks are not closure; synthetic actors are retired and remaining certification is unproven.'
          : 'Local implementation is not hosted certification. No Gate 4 hosted mutation has been authorized.',
      blockers:
        gate4Progress.hostedMutationAuthorized === true
          ? [
              'Hosted run stopped on invalid expired-consent fixture; remaining authenticated checks and independent read-back are unproven',
            ]
          : [
              'Hosted execution and persistence certification require the scoped authorization checkpoint',
            ],
      nextAction:
        gate4Progress.hostedMutationAuthorized === true
          ? 'Resume only after scoped authorization to reactivate the same retired synthetic actors; never replay the migration'
          : 'Complete local checks and read-only preflight; request one bundled hosted authorization',
      evidence: Object.entries(gate4Evidence).map(([id, e]) => ({
        label: e.label,
        href: `/api/build-gates/evidence?id=${id}`,
        available: Boolean(files.get(e.file)),
      })),
    });
    if (gate4Progress.hostedExecutionState === 'CERTIFIED_RETIRED') {
      gates[3].phase = 'HOSTED SLICE PASSED / CLOSURE COVERAGE INCOMPLETE';
      gates[3].detail =
        'The bounded synthetic appointment slice passed 59 hosted checks and cleanup. Full Gate 4 closure coverage remains incomplete.';
      gates[3].blockers = [
        'Distinct WhatsMedi Next recommendation-to-authorization evidence and the full governed AI Agent CRM write loop remain unproven',
      ];
      gates[3].nextAction =
        'Resolve the recorded closure coverage gaps; preserve the 59 passing hosted checks and retired fixtures. Never replay the migration.';
    }
  } else
    gates[3].nextAction =
      'Gate 4 is NOT AUTHORIZED; await explicit authorization';
  applyGate4Closure(gates[3], files, now);
  const gate5Progress = parse(files.get('docs/gates/gate-5/PROGRESS.json')?.text);
  if (gate5Progress.state === 'IN_PROGRESS' && gates.slice(0,4).every(g=>g.closureState==='CLOSED'&&g.warning===null)) {
    const technicallyCertified =
      gate5Progress.technicalCertification === 'PASS' &&
      gate5Progress.hostedSyntheticCertification === 'PASS' &&
      gate5Progress.hostedNegativeCases === '7/7' &&
      gate5Progress.hostedCleanup === 'PASS' &&
      gate5Progress.postCleanupIntegrity === 'PASS';
    Object.assign(gates[4], {
      state: 'IN_PROGRESS',
      phase: technicallyCertified
        ? 'TECHNICALLY CERTIFIED — REAL-WORLD PILOT PENDING'
        : 'REAL-SUPPLY IMPLEMENTATION',
      detail: technicallyCertified
        ? 'Software path and synthetic hosted certification are recorded as passed. Gate 5 remains OPEN pending usable deployed Provider Portal, independent genuine provider participation and credential verification, real seeker/consent, actual consultation, and G5.9/G5.10.'
        : 'CareNetwork and Marketplace appointment slice. Genuine provider certification remains required.',
      implementation: technicallyCertified
        ? 'Gate 5 software readiness certified; genuine healthcare supply and fulfilment remain unproven.'
        : 'Additive supply contracts and provider-owned request workflow',
      blockers: technicallyCertified
        ? [
            'Usable deployed Provider Portal environment',
            'Independent genuine provider participation',
            'Independent credential verification',
            'Real seeker and consent',
            'Actual consultation',
            'G5.9 Genuine Healthcare Supply',
            'G5.10 Genuine Healthcare Fulfilment',
          ]
        : ['Genuine provider participation and independently authenticated hosted E2E remain to be certified.'],
      nextAction: technicallyCertified
        ? 'Complete the independently evidenced real-world provider pilot; Gate 5 closure remains OPEN.'
        : 'Verify Gate 5 software and genuine provider participation',
    });
    if (technicallyCertified) {
      gates[5].state = 'IN_PROGRESS';
      gates[5].closureState = 'OPEN';
      gates[5].phase = 'SECURITY + PRIVACY + SAFETY + AUDIT';
      gates[5].detail =
        'Gate 6 work started while Gate 5 remains technically certified and OPEN for its genuine real-world pilot. Security controls require Gate 6 evidence before closure.';
      gates[5].implementation =
        'Reuse security, privacy, clinical safety and audit controls established across Gates 1–5; close only on the Gate 6 contract evidence.';
      gates[5].blockers = [
        'Gate 6 acceptance evidence has not yet been completed or independently reviewed.',
      ];
      gates[5].nextAction =
        'Complete Gate 6 control evidence and independent review';
      gates[5].evidence = Object.entries(gate6Evidence).map(([id, e]) => ({
        label: e.label,
        href: `/api/build-gates/evidence?id=${id}`,
        available: Boolean(files.get(e.file)),
      }));
      const g6 = parse(files.get(gate6Evidence['gate6-verification'].file)?.text);
      if (g6.gate === 6 && g6.criteria && typeof g6.criteria === 'object') {
        const criteria = Object.entries(g6.criteria as Record<string, unknown>);
        gates[5].acceptance = {
          proven: criteria.filter(([, status]) => status === 'PASS').length,
          total: 12,
          reported: 12,
        };
        gates[5].checks = criteria.map(([id, status]) => ({
          label: id,
          status: status === 'PASS' ? 'PASS' : status === 'FAIL' ? 'FAIL' : 'UNKNOWN',
          source: 'GATE 6 EXECUTABLE VERIFICATION',
          path: gate6Evidence['gate6-verification'].file,
          timestamp: typeof g6.verifiedAt === 'string' ? g6.verifiedAt : null,
          freshness: freshness(typeof g6.verifiedAt === 'string' ? g6.verifiedAt : null, now.getTime()),
          result: status === 'PASS' ? 'Executable local proof passed' : 'Hosted proof or independent review remains unverified',
        }));
        gates[5].blockers = Array.isArray(g6.blockers) ? g6.blockers.filter((item): item is string => typeof item === 'string') : gates[5].blockers;
      }
      if (g6.gate === 6 && g6.state === 'CLOSED' && g6.independentReview === 'PASS' && g6.allCriteriaPassed === true) {
        gates[5].state = 'CLOSED';
        gates[5].closureState = 'CLOSED';
        gates[5].phase = 'SECURITY + PRIVACY + SAFETY + AUDIT — VERIFIED';
        gates[5].blockers = [];
        gates[5].warning = null;
        gates[5].nextAction = 'Preserve Gate 6 verification evidence';
        gates[5].acceptance = { proven: 12, total: 12, reported: 12 };
        gates[5].evidenceAt = typeof g6.verifiedAt === 'string' ? g6.verifiedAt : null;
        gates[5].verifiedAt = gates[5].evidenceAt;
        gates[5].freshness = freshness(gates[5].evidenceAt, now.getTime());
        gates[5].checks = Object.entries(g6.criteria ?? {}).map(([id, status]) => ({
          label: id,
          status: status === 'PASS' ? 'PASS' : 'FAIL',
          source: 'GATE 6 EXECUTABLE VERIFICATION',
          path: gate6Evidence['gate6-verification'].file,
          timestamp: gates[5].verifiedAt,
          freshness: gates[5].freshness,
          result: status === 'PASS' ? 'Recorded executable proof passed' : 'Proof missing or failed',
        }));
      }
    }
  }
  return enforceSequence(gates);
}
