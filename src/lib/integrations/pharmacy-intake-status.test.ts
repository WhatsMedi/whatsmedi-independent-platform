import { describe, expect, it } from 'vitest';

import { isConfirmedPharmacyIntake } from '@/lib/integrations/pharmacy-intake-status';

describe('pharmacy intake duplicate acknowledgement', () => {
  it('acknowledges only a CRM-confirmed intake', () => {
    expect(isConfirmedPharmacyIntake('CRM_CREATED')).toBe(true);
  });

  it.each(['RECEIVED', 'FAILED', 'CANCELLED', 'processing', '', null, undefined])(
    'fails closed for unconfirmed status %s',
    (status) => {
      expect(isConfirmedPharmacyIntake(status)).toBe(false);
    },
  );
});
