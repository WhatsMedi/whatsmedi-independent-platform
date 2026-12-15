import { describe, expect, it } from 'vitest';
import { projectServiceAssurance, type DiagnosticsEvidence } from './service-assurance';

type Event = DiagnosticsEvidence['events'][number];
const tenantId = 'synthetic-tenant';
const date = (time: string) => `2026-11-28T${time}:00.000Z`;
const config = { tenantId, start: date('09:00'), end: date('12:00'), responseMinutes: 20, upgradeThreshold: 2 };
const coverage = { kind: 'synthetic' as const, windowStart: config.start, through: config.end, includesOpenBacklog: true };
const event = (requestId: string, name: Event['event'], time: string): Event => ({ tenantId, requestId, event: name, at: date(time) });
const created = (id: string, time: string) => event(id, 'care_request_created', time);
const replay = (events: readonly Event[], sourceCoverage: DiagnosticsEvidence['coverage'] = coverage) =>
  projectServiceAssurance(config, { tenantId, coverage: sourceCoverage, events });

describe('diagnostics service assurance — offline projection', () => {
  it('deduplicates events and distinguishes recovery from actual fulfilment', () => {
    const booking = created('booking-1', '09:10');
    const initial = replay([booking, booking]);
    expect(initial.evidenceStatus).toBe('SYNTHETIC');
    expect(initial.delivery).toEqual({ started: 1, confirmed: 0, fulfilled: 0, newlyStalled: 1, recovered: 0, open: 1 });
    expect(initial.gaps[0]).toMatchObject({ owner: 'Provider Operations', overdueAt: date('09:30'), status: 'open' });
    const accepted = event('booking-1', 'care_request_accepted', '09:50');
    const recovered = replay([accepted, created('booking-2', '10:00'), booking, accepted]);
    expect(recovered.gaps.map(x => x.status)).toEqual(['recovered', 'open']);
    expect(recovered.delivery?.fulfilled).toBe(0);
    expect(recovered.upgrade).toMatchObject({ state: 'proposed', affectedRequests: 2 });
    expect(replay([booking, accepted, event('booking-1', 'care_request_completed', '11:00')]).delivery?.fulfilled).toBe(1);
  });
  it('includes earlier backlog, excludes future events, and does not call cancellation recovery', () => {
    const result = replay([
      created('prior', '08:00'),
      created('cancelled', '09:15'), event('cancelled', 'care_request_cancelled', '11:20'),
      created('on-time', '10:00'), event('on-time', 'care_request_accepted', '10:20'),
      created('recent', '11:55'), event('recent', 'care_request_accepted', '12:01'),
    ]);
    expect(result.delivery).toMatchObject({ open: 1, newlyStalled: 1, recovered: 0, confirmed: 1 });
    expect(result.gaps.map(x => x.status)).toEqual(['open', 'closed_without_recovery']);
  });
  it('fails closed on incomplete evidence or inconsistent milestones', () => {
    const booking = created('booking', '09:10');
    for (const source of [null, { ...coverage, through: date('11:59') }, { ...coverage, includesOpenBacklog: false }]) {
      expect(replay([booking], source)).toMatchObject({ evidenceStatus: 'UNVERIFIED', delivery: null, gaps: [], upgrade: null });
    }
    expect(replay([booking, created('booking', '09:11')]).evidenceStatus).toBe('UNVERIFIED');
    expect(replay([booking, event('booking', 'care_request_completed', '09:09')]).evidenceStatus).toBe('UNVERIFIED');
    const accepted = event('booking', 'care_request_accepted', '09:50');
    expect(replay([booking, accepted, event('booking', 'care_request_rejected', '10:00')]).evidenceStatus).toBe('UNVERIFIED');
    expect(replay([booking, accepted, event('booking', 'care_request_completed', '10:00'), event('booking', 'care_request_cancelled', '11:00')]).evidenceStatus).toBe('UNVERIFIED');
  });
  it('rejects cross-tenant evidence and invalid configuration', () => {
    expect(() => replay([{ ...created('booking', '09:10'), tenantId: 'other' }])).toThrow(/one tenant/);
    expect(() => projectServiceAssurance({ ...config, responseMinutes: 0 }, { tenantId, coverage, events: [] })).toThrow(/thresholds/);
  });
});
