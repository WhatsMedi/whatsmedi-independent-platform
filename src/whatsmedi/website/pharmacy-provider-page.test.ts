import { describe, expect, it } from 'vitest';
import {
  PHARMACY_PROVIDER_FAQS,
  PHARMACY_NETWORK_JOURNEY,
  PHARMACY_NETWORK_OFFERINGS,
  PHARMACY_NETWORK_ENTRY,
} from './pharmacy-provider-page';

describe('UP pharmacy network provider proposition', () => {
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

  it('prioritizes digital identity and regulatory readiness', () => {
    expect(PHARMACY_NETWORK_JOURNEY.slice(0, 3).map(([title]) => title)).toEqual([
      'Get Digital', 'Get Verified', 'Get Compliance Ready',
    ]);
    expect(PHARMACY_NETWORK_OFFERINGS.map(([title]) => title)).toContain('Regulatory readiness');
  });

  it('offers only the intended informational and registration destinations', () => {
    expect(Object.values(PHARMACY_NETWORK_ENTRY)).toEqual([
      '/early-access/provider_organization', '/login', '/trust',
    ]);
  });

  it('does not represent unverified activation, compliance or commerce as live', () => {
    const answers = PHARMACY_PROVIDER_FAQS.map(([, answer]) => answer).join(' ');
    expect(answers).toContain('separate verification and release gates pass');
    expect(answers).toContain('does not offer medicine ordering, prescription fulfilment, quotation, medicine payments or delivery');
    expect(answers).toContain('the pharmacy remains responsible for compliance');
    expect(answers).toContain('Final terms and availability are subject to approval');
  });
});
