import { describe, expect, it } from 'vitest';
import { PHARMACY_CAPABILITIES, PHARMACY_OUTCOMES, PHARMACY_WORKFLOW_STAGES } from './workflow-contract';

describe('pharmacy workflow recovery contract', () => {
  it('keeps the protected request-to-fulfilment sequence explicit', () => {
    expect(PHARMACY_WORKFLOW_STAGES).toEqual([
      'Authenticated customer request', 'Private prescription intake (when required)',
      'Pharmacist review and compliance decision', 'Availability or quote preparation',
      'Consent-bound customer approval', 'Order conversion only after approved quote',
      'Pharmacist final check and fulfilment status', 'Support, refill and reorder follow-up',
    ]);
  });
  it('does not represent payment, delivery or live messaging as verified', () => {
    expect(new Set(PHARMACY_CAPABILITIES.filter(([, , status]) => status === 'UNAVAILABLE').map(([title]) => title))).toEqual(new Set([
      'WhatsApp-first communication', 'My Pharmacy™, Refills and Reorders', 'Pricing and commercial model',
    ]));
    expect(PHARMACY_CAPABILITIES.find(([title]) => title === 'Secure medicine request-to-delivery journey')?.[2]).toBe('DEMO');
  });
  it('keeps provider outcomes linked to existing routes', () => {
    expect(PHARMACY_OUTCOMES.map(([, , , href]) => href).filter(Boolean)).toEqual(['/pharmacy', '/pharmacy/request', '/provider', '/pharmacy']);
  });
});
