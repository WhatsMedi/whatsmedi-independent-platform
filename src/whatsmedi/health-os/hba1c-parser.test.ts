import { describe, expect, it } from 'vitest';
import { parseSyntheticHba1cReport } from './hba1c-parser';

const valid = 'Test: HbA1c\nValue: 6.4\nUnit: %\nReport date: 2026-11-05\nReference/context: Synthetic laboratory report';

describe('deterministic synthetic HbA1c parser', () => {
  it('extracts only fields present in the artifact', () => {
    expect(parseSyntheticHba1cReport(valid)).toEqual({ testName: 'HbA1c', value: 6.4, unit: '%', reportDate: '2026-11-05', referenceContext: 'Synthetic laboratory report' });
  });
  it.each(['Test: HbA1c\nUnit: %\nReport date: 2026-11-05', 'Test: HbA1c\nValue: six\nUnit: %\nReport date: 2026-11-05', 'Test: CBC\nValue: 6.4\nUnit: %\nReport date: 2026-11-05', 'Test: HbA1c\nValue: 6.4\nUnit: mmol/L\nReport date: 2026-11-05', 'Test: HbA1c\nValue: 6.4\nUnit: %\nReport date: 2026-11-05\nTest: HbA1c\nValue: 6.5'])('fails closed: %s', (report) => {
    expect(() => parseSyntheticHba1cReport(report)).toThrow();
  });
});
