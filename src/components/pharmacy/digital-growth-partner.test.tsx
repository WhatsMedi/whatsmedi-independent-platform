import { describe, expect, it } from 'vitest';
import { DIGITAL_GROWTH_VISIBLE_ACTIONS } from './digital-growth-partner';

describe('Pharmacy Digital Growth partner surface', () => {
  it('exposes only the controlled B2.1 actions', () => {
    expect(DIGITAL_GROWTH_VISIBLE_ACTIONS).toEqual([
      'Private profile', 'Secure QR/profile link', 'Permitted local-presence settings', 'Pause digital growth', 'Non-destructive exit',
    ]);
    expect(DIGITAL_GROWTH_VISIBLE_ACTIONS.join(' ').toLowerCase()).not.toMatch(/prescription|checkout|payment|delivery|message/);
  });
});
