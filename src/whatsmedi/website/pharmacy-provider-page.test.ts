import { describe, expect, it } from 'vitest';
import { PHARMACY_PROVIDER_FAQS } from './pharmacy-provider-page';

describe('reconciled pharmacy provider FAQs', () => {
  it('preserves pharmacy identity and customer-relationship ownership', () => {
    expect(PHARMACY_PROVIDER_FAQS).toContainEqual([
      'Will WhatsMedi change my pharmacy name?',
      'No. Your pharmacy keeps its independent identity and brand.',
    ]);
    expect(PHARMACY_PROVIDER_FAQS).toContainEqual([
      'Will WhatsMedi own my customers?',
      'No. The customer–pharmacy relationship remains visible and accountable to the pharmacy.',
    ]);
  });

  it('does not represent unverified activation or regulated transactions as live', () => {
    const answers = PHARMACY_PROVIDER_FAQS.map(([, answer]) => answer).join(' ');

    expect(answers).toContain('separate verification and release gates pass');
    expect(answers).toContain('Sensitive request, review, approval and payment steps require secure governed workflows');
  });
});
