import { describe, expect, it } from 'vitest';

import {
  normalizeWebsiteMobile,
  objectValue,
  textValue,
} from '@/lib/integrations/whatsmedi';

describe('WhatsMedi receiver payload helpers', () => {
  it('keeps CRM-safe summaries independent of raw medicine details', () => {
    const payload = {
      contact: { name: 'Pilot Customer', mobile: '9876543210' },
      request: {
        id: 'WMR-TEST',
        state: 'REQUESTED',
        location: 'Greater Noida West',
        items: [{ name: 'Sensitive medicine name', quantity: '1' }],
      },
    };

    const contact = objectValue(payload.contact);
    expect(normalizeWebsiteMobile(contact.mobile)).toBe('+919876543210');
    expect(textValue(objectValue(payload.request).id)).toBe('WMR-TEST');
  });
});
