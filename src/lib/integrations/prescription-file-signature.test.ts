import { describe, expect, it } from 'vitest';

import { matchesPrescriptionSignature } from '@/lib/integrations/prescription-file-signature';

describe('prescription upload file signatures', () => {
  it('accepts recognizable JPEG, PNG and PDF signatures', () => {
    expect(matchesPrescriptionSignature('image/jpeg', new Uint8Array([255, 216, 255, 0]))).toBe(true);
    expect(matchesPrescriptionSignature('image/png', new Uint8Array([137,80,78,71,13,10,26,10]))).toBe(true);
    expect(matchesPrescriptionSignature('application/pdf', new Uint8Array([37,80,68,70,45,49]))).toBe(true);
  });
  it('rejects mismatched, unsupported and truncated signatures', () => {
    expect(matchesPrescriptionSignature('application/pdf', new Uint8Array([255,216,255]))).toBe(false);
    expect(matchesPrescriptionSignature('image/png', new Uint8Array([137,80]))).toBe(false);
    expect(matchesPrescriptionSignature('text/plain', new Uint8Array([37,80,68,70,45]))).toBe(false);
  });
});
