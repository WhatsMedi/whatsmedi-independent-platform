import { describe, expect, it } from 'vitest';
import { SEEKER_CONSENT_GUARDRAIL, SEEKER_SAFE_PATH, SEEKER_URGENT_CARE_NOTICE } from '@/whatsmedi/website/seeker-public-contract';

describe('reconciled seeker safety journey', () => {
  it('keeps the source journey as a governed continuum', () => {
    expect(SEEKER_SAFE_PATH).toEqual([
      'Understand a healthcare question and prepare only the relevant context.',
      'Explore a suitable professional scope, service area and actual availability when an approved service is available.',
      'Confirm the service, timing, preparation, price and responsible provider through a governed flow.',
      'Continue with verified outcomes, outstanding needs and appropriate follow-up.',
    ]);
  });

  it('makes consent and emergency limits explicit without claiming a live care service', () => {
    expect(SEEKER_CONSENT_GUARDRAIL).toContain('purpose-specific consent');
    expect(SEEKER_URGENT_CARE_NOTICE).toContain('not an emergency response');
  });
});
