export type Hba1cObservation = {
  testName: 'HbA1c';
  value: number;
  unit: '%';
  reportDate: string;
  referenceContext: string | null;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const VALUE = /^\d+(?:\.\d+)?$/;

/** Parses only the approved synthetic plain-text report shape. */
export function parseSyntheticHba1cReport(input: string): Hba1cObservation {
  const lines = input.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const read = (name: string) => lines.find((line) => line.startsWith(`${name}:`))?.slice(name.length + 1).trim() ?? null;
  const testName = read('Test');
  const valueText = read('Value');
  const unit = read('Unit');
  const reportDate = read('Report date');
  const referenceContext = read('Reference/context');
  if (testName !== 'HbA1c' || !valueText || !VALUE.test(valueText) || unit !== '%' || !reportDate || !DATE.test(reportDate)) {
    throw new Error('Unsupported or incomplete HbA1c report');
  }
  if (lines.filter((line) => line.startsWith('Test: HbA1c')).length !== 1) {
    throw new Error('Ambiguous HbA1c report');
  }
  const value = Number(valueText);
  if (!Number.isFinite(value) || value < 0 || value > 100) throw new Error('Invalid HbA1c value');
  return { testName: 'HbA1c', value, unit: '%', reportDate, referenceContext };
}
