import { describe, expect, it } from 'vitest';
import { parseDigitalGrowthAction } from './parse-action';

describe('Pharmacy digital-growth route contract', () => {
  it('accepts only the explicit B2.1 action set', () => {
    expect(parseDigitalGrowthAction({ action: 'configure', settings: { enabledServices: [] } })).toMatchObject({ action: 'configure' });
    expect(parseDigitalGrowthAction({ action: 'pause', reason: 'Owner requested pause' })).toMatchObject({ action: 'pause' });
    for (const action of ['prescription_upload', 'medicine_order', 'checkout', 'payment', 'delivery', 'message_send', 'public_listing', 'unknown'])
      expect(() => parseDigitalGrowthAction({ action })).toThrow(/Unsupported digital-growth action/);
  });
  it('rejects malformed request bodies before any actor or persistence call', () => {
    expect(() => parseDigitalGrowthAction(null)).toThrow(/request required/);
    expect(() => parseDigitalGrowthAction({})).toThrow(/Unsupported/);
  });
});
