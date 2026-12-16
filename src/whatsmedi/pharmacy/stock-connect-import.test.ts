import { describe, expect, it } from 'vitest';
import { previewStockCsv, STOCK_HEADERS, STOCK_MAX_ROWS } from './stock-connect-import';
const header = STOCK_HEADERS.join(',');
const csv = (...rows: string[]) => [header, ...rows].join('\n');

describe('Stock Connect private CSV preview', () => {
  it('accepts UTF-8 BOM, CRLF, quoted names, zero stock and exact paise', () => {
    expect(previewStockCsv('\uFEFF' + header + '\r\nAB-1,"Synthetic, tablet",10 tablets,0,120.05,99.9\r\n'))
      .toEqual({ state: 'preview', rows: [{ sku: 'AB-1', medicineName: 'Synthetic, tablet', packSize: '10 tablets', quantity: 0, mrpPaise: 12005, pricePaise: 9990 }], writeAuthorized: false });
  });
  it('rejects invalid quantities and decimal prices', () => {
    for (const qty of ['-1', '1.5', '1e3', '0001', '10000000', 'NaN'])
      expect(previewStockCsv(csv('A,Test,10,' + qty + ',100,90'))).toMatchObject({ state: 'invalid', issues: [{ row: 2, code: 'invalid_field' }] });
    for (const price of ['0', '-1', '10.001', '1e2', 'NaN', ' 90'])
      expect(previewStockCsv(csv('A,Test,10,2,100,' + price))).toMatchObject({ state: 'invalid', issues: [{ row: 2, code: 'invalid_field' }] });
  });
  it('rejects a price above MRP', () => {
    expect(previewStockCsv(csv('A,Test,10,2,100,100.01'))).toEqual({ state: 'invalid', issues: [{ row: 2, code: 'price_above_mrp' }] });
  });
  it('blocks duplicate SKUs and flags potential product duplicates for review', () => {
    const first = 'A,Test,10,1,100,90';
    expect(previewStockCsv(csv(first, 'a,Other,10,1,100,90'))).toEqual({ state: 'invalid', issues: [{ row: 3, code: 'duplicate_sku' }] });
    expect(previewStockCsv(csv(first, 'B,test,10,1,100,90'))).toEqual({ state: 'invalid', issues: [{ row: 3, code: 'possible_duplicate_product' }] });
  });
  it('blocks formula-like values and unsafe control characters', () => {
    for (const name of ['=1+1', '+SUM', '-bad', '@abc', '\tBad', '\u202eBad', '＝1'])
      expect(previewStockCsv(csv('A,' + name + ',10,1,100,90'))).toEqual({ state: 'invalid', issues: [{ row: 2, code: 'invalid_field' }] });
  });
  it('rejects malformed records and never returns partial data', () => {
    for (const row of ['A,"Unclosed,10,1,100,90', 'A,Test,10,1,100,90,extra', 'A,"Test"x,10,1,100,90', 'A,Test,10,1,100'])
      expect(previewStockCsv(csv(row))).toEqual({ state: 'invalid', issues: [{ row: 2, code: 'invalid_csv' }] });
    expect(previewStockCsv(csv('A,Test,10,1,100,90', 'B,Other,10,-1,100,90')))
      .toEqual({ state: 'invalid', issues: [{ row: 3, code: 'invalid_field' }] });
  });
  it('requires a nonempty import with correct headers and bounded size', () => {
    expect(previewStockCsv(header)).toEqual({ state: 'invalid', issues: [{ row: 2, code: 'empty_import' }] });
    expect(previewStockCsv('wrong')).toEqual({ state: 'invalid', issues: [{ row: 1, code: 'invalid_header' }] });
    expect(previewStockCsv(null)).toEqual({ state: 'invalid', issues: [{ row: 1, code: 'invalid_csv' }] });
    expect(previewStockCsv('x'.repeat(1024 * 1024 + 1))).toEqual({ state: 'invalid', issues: [{ row: 1, code: 'limit_exceeded' }] });
    expect(previewStockCsv(csv(...Array(STOCK_MAX_ROWS + 1).fill('A,Test,10,1,100,90')))).toEqual({ state: 'invalid', issues: [{ row: 1, code: 'limit_exceeded' }] });
  });
});
