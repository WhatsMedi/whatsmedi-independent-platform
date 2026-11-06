import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import {
  getBuildGates,
  readEvidenceFile,
  gate3Sources,
  enforceSequence,
  summarizeGates,
  type Reader,
} from './gates';
import { GateOverview } from '@/app/build-control/gate-overview';
import { GET as evidenceGET } from '@/app/api/build-gates/evidence/route';
import { GET } from '@/app/api/build-gates/route';
import { gate3ClosureEvidence, gate4Evidence } from './evidence';
const now = new Date('2026-09-27T12:00:00+05:30');
// Exercise the pre-closure fallback independently of later accepted certificates.
const fresh: Reader = async (file) => {
  if (file === gate4Evidence['gate4-progress'].file)
    throw Error('Pre-Gate-4 fixture');
  if (file === gate3ClosureEvidence['gate3-certificate'].file)
    throw Error('Pre-closure fixture');
  return {
    ...(await readEvidenceFile(file)),
    timestamp: now.toISOString(),
  };
};
const change =
  (file: string, text: string): Reader =>
  async (path) =>
    path === file ? { text, timestamp: now.toISOString() } : fresh(path);
describe('canonical gate evaluator', () => {
  it('keeps recorded closure separate from current verified evidence', async () => {
    const gates = await getBuildGates(async () => {
      throw Error('missing');
    }, now);

    expect(summarizeGates(gates)).toMatchObject({
      closed: 2,
      recordedClosed: 2,
      verifiedClosed: 0,
      firstRecordedClosureNeedingReview: 1,
    });

    const html = renderToStaticMarkup(
      createElement(GateOverview, { gates, error: '' })
    );
    expect(html).toContain('Current closure evidence:');
    expect(html).toContain('Review recorded closure for Gate 1.');
  });

  it('registers all original programme contracts for all healthcare providers without unlocking G7 or G8', async () => {
    const gates = await getBuildGates(async () => {
      throw Error('No repository evidence');
    }, now);

    expect(gates.map((gate) => gate.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(gates.map((gate) => gate.programme.title)).toEqual([
      'Architecture, Foundations and Contracts',
      'CRM, Identity, Provider Onboarding and Patient Journeys',
      'WhatsMedi Health OS and Health Orbit™',
      'MedCareGPT™, WhatsMedi Next™, AI Workforce and Governed Action',
      'CareNetwork™, Provider Infrastructure and Healthcare Commerce',
      'Security, Privacy, Clinical Safety and Audit',
      'Production, Reliability, Operations and Scale',
      'Controlled Real-User Pilot, Acceptance and Scale',
    ]);
    for (const gate of gates) {
      expect(gate.programme.appliesTo).toBe('ALL_HEALTHCARE_PROVIDERS');
      expect(gate.programme.acceptanceScope).toMatch(/\S/);
      expect(gate.workflowAttribution).toEqual({
        testedProviderCategory: null,
        resultScope: 'SHARED_PLATFORM',
      });
    }
    expect(gates.slice(6)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          number: 7,
          locked: true,
          closureState: 'OPEN',
          state: 'NOT_STARTED',
        }),
        expect.objectContaining({
          number: 8,
          locked: true,
          closureState: 'OPEN',
          state: 'NOT_STARTED',
        }),
      ])
    );
  });

  it('returns eight universal programme rows from the build-gates API', async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      gates: Array<{
        number: number;
        programme: { appliesTo: string };
        workflowAttribution: { testedProviderCategory: string | null };
        locked: boolean;
      }>;
    };

    expect(payload.gates).toHaveLength(8);
    expect(payload.gates.map((gate) => gate.number)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ]);
    expect(payload.gates.every((gate) => gate.programme.appliesTo === 'ALL_HEALTHCARE_PROVIDERS')).toBe(true);
    expect(payload.gates.every((gate) => gate.workflowAttribution.testedProviderCategory === null)).toBe(true);
    expect(payload.gates[6].locked).toBe(true);
    expect(payload.gates[7].locked).toBe(true);
  });

  it('reports missing current Gate 3 evidence without erasing recorded closures', async () => {
    const gates = await getBuildGates(fresh, now);
    expect(gates.map((g) => g.state)).toEqual([
      'REGRESSION_DETECTED',
      'REGRESSION_DETECTED',
      'REGRESSION_DETECTED',
      ...Array(5).fill('NOT_STARTED'),
    ]);
    expect(summarizeGates(gates)).toMatchObject({
      closed: 2,
      inProgress: 0,
      notStarted: 5,
      current: { number: 3 },
    });
    const html = renderToStaticMarkup(
      createElement(GateOverview, { gates, error: '' })
    );
    expect(html).toContain('REGRESSION DETECTED');
    expect(html).toContain('HEALTH OS');
    expect(gates[2].acceptance).toBeNull();
  });
  it('cannot close Gate 3 from passing results, code or arbitrary report text', async () => {
    const gates = await getBuildGates(
      change(gate3Sources.report, 'GATE 3 CLOSED; all code exists'),
      now
    );
    expect(gates[2].closureState).toBe('OPEN');
    expect(gates[2].state).toBe('REGRESSION_DETECTED');
  });
  it('locks Gate 4 while Gate 3 is open and marks unauthorized work', async () => {
    const gates = await getBuildGates(fresh, now);
    expect(gates[3]).toMatchObject({ state: 'NOT_STARTED', locked: true });
    gates[3].state = 'IN_PROGRESS';
    expect(enforceSequence(gates)[3].state).toBe('REGRESSION_DETECTED');
  });
  it.each(['summary', 'tests', 'build', 'typecheck'] as const)(
    'missing %s cannot become PASS',
    async (key) => {
      const gates = await getBuildGates(async (path) => {
        if (path === gate3Sources[key]) throw Error('missing');
        return fresh(path);
      }, now);
      expect(gates[2].acceptance).toBeNull();
      expect(gates[2].checks.some((c) => c.status === 'UNKNOWN')).toBe(true);
    }
  );
  it('marks stale results UNKNOWN and visibly STALE without deleting work state', async () => {
    const gates = await getBuildGates(
      async (file) => ({
        ...(await fresh(file)),
        timestamp: '2026-09-01T00:00:00Z',
      }),
      now
    );
    expect(gates[2].state).toBe('REGRESSION_DETECTED');
    expect(gates[2].checks.every((c) => c.status !== 'PASS')).toBe(true);
    expect(
      renderToStaticMarkup(createElement(GateOverview, { gates, error: '' }))
    ).toContain('STALE');
  });
  it('preserves explicit historical closure when original evidence disappears', async () => {
    const gates = await getBuildGates(async (path) => {
      if (path.includes('CLOSURE-REPORT')) throw Error('missing');
      return fresh(path);
    }, now);
    for (const gate of gates.slice(0, 2)) {
      expect(gate.closureState).toBe('CLOSED');
      expect(gate.closedOn).toBe('2026-09-26');
      expect(gate.warning).toBeTruthy();
    }
  });
  it('surfaces regression against closed history', async () => {
    const gates = await getBuildGates(
      change(gate3Sources.tests, 'Tests 1 failed | 80 passed'),
      now
    );
    expect(gates[0]).toMatchObject({
      state: 'REGRESSION_DETECTED',
      closureState: 'CLOSED',
    });
    expect(gates[0].warning).toContain('REGRESSION WARNING');
  });
  it('refresh rereads evidence and reports an uncached timestamp', async () => {
    const reader = vi.fn(fresh);
    await getBuildGates(reader, now);
    const count = reader.mock.calls.length;
    await getBuildGates(reader, new Date(now.getTime() + 1000));
    expect(reader.mock.calls.length).toBe(count * 2);
    const response = await GET();
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect((await response.json()).checkedAt).toBeTruthy();
  });
  it('changed test evidence changes the next evaluated result', async () => {
    expect(
      (await getBuildGates(fresh, now))[2].checks.find(
        (c) => c.label === 'Targeted tests'
      )?.status
    ).toBe('UNKNOWN');
    expect(
      (
        await getBuildGates(change(gate3Sources.tests, 'Tests 1 failed'), now)
      )[2].checks.find((c) => c.label === 'Targeted tests')?.status
    ).toBe('FAIL');
  });
  it('malformed summary cannot yield a passing current checklist', async () => {
    expect(
      (await getBuildGates(change(gate3Sources.summary, '{bad'), now))[2]
        .acceptance
    ).toBeNull();
  });
  it('contradictory compiler and build logs override a successful old summary', async () => {
    const typecheck = await getBuildGates(
      change(
        gate3Sources.typecheck,
        'tsc --noEmit\nerror TS2304: missing name'
      ),
      now
    );
    expect(
      typecheck[2].checks.find((c) => c.label === 'Typecheck')?.status
    ).toBe('FAIL');
    const build = await getBuildGates(
      change(
        gate3Sources.build,
        'Compiled successfully\nFinalizing page optimization\nBuild failed'
      ),
      now
    );
    expect(
      build[2].checks.find((c) => c.label === 'Production build')?.status
    ).toBe('FAIL');
  });
  it('future evidence timestamps cannot produce PASS', async () => {
    const gates = await getBuildGates(
      async (file) => ({
        ...(await fresh(file)),
        timestamp: '2099-01-01T00:00:00Z',
      }),
      now
    );
    expect(gates[2].checks.every((c) => c.status !== 'PASS')).toBe(true);
  });
  it('serves allowlisted Gate 3 audit evidence', async () => {
    const response = await evidenceGET(
      new Request('http://localhost/api/build-gates/evidence?id=gate3-audit')
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('Observation');
  });
  it.each(['../../.env.local', '__proto__', 'unknown'])(
    'denies arbitrary evidence path %s',
    async (id) => {
      expect(
        (
          await evidenceGET(
            new Request(
              'http://localhost/api/build-gates/evidence?id=' +
                encodeURIComponent(id)
            )
          )
        ).status
      ).toBe(404);
    }
  );
});
