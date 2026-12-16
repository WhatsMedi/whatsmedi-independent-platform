/** Private stock-import preview. No database write, publication, order or price offer. */
export const STOCK_HEADERS = ['sku', 'medicine_name', 'pack_size', 'quantity', 'mrp_inr', 'price_inr'] as const;
export const STOCK_MAX_ROWS = 5000;
const MAX_BYTES = 1024 * 1024;
export type StockRow = Readonly<{ sku: string; medicineName: string; packSize: string; quantity: number; mrpPaise: number; pricePaise: number }>;
export type StockIssue = Readonly<{ row: number; code: 'invalid_csv' | 'invalid_header' | 'limit_exceeded' | 'invalid_field' | 'duplicate_sku' | 'possible_duplicate_product' | 'price_above_mrp' | 'empty_import' }>;
export type StockPreview = Readonly<{ state: 'invalid'; issues: readonly StockIssue[] }> | Readonly<{ state: 'preview'; rows: readonly StockRow[]; writeAuthorized: false }>;

function invalid(row: number, code: StockIssue['code']): StockPreview {
  return { state: 'invalid', issues: [{ row, code }] };
}

/** Single physical line per record; quoted commas and escaped quotes supported. */
function csvLine(line: string): string[] | null {
  const cells: string[] = [];
  let field = '', mode: 'start' | 'plain' | 'quoted' | 'closed' = 'start';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (mode === 'quoted') {
      if (ch === '"') {
        if (line[i + 1] === '"') { field += '"'; i++; }
        else mode = 'closed';
      } else field += ch;
    } else if (ch === ',') {
      cells.push(field); field = ''; mode = 'start';
      if (cells.length >= STOCK_HEADERS.length) return null;
    } else if (ch === '"' && mode === 'start') mode = 'quoted';
    else if (ch === '"' || mode === 'closed') return null;
    else { field += ch; mode = 'plain'; }
  }
  if (mode === 'quoted') return null;
  cells.push(field);
  return cells;
}

function text(raw: string, max: number): string | null {
  const value = raw.normalize('NFKC').trim().replace(/ +/g, ' ');
  // Reject formula-like cells and control characters, including bidi controls.
  if (!value || value.length > max || /^[=+\-@]/.test(value) || /[\p{Cc}\p{Cf}]/u.test(raw) || /[\p{Cc}\p{Cf}]/u.test(value)) return null;
  return value;
}

function integer(raw: string): number | null {
  return /^(?:0|[1-9]\d{0,6})$/.test(raw) ? Number(raw) : null;
}
function paise(raw: string): number | null {
  if (!/^(?:0|[1-9]\d{0,6})(?:\.\d{1,2})?$/.test(raw)) return null;
  const [whole, decimal = ''] = raw.split('.');
  const value = Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
  return value > 0 ? value : null;
}

/** All-or-nothing validation; duplicate rows require correction before import. */
export function previewStockCsv(raw: unknown): StockPreview {
  if (typeof raw !== 'string') return invalid(1, 'invalid_csv');
  if (raw.length > MAX_BYTES || new TextEncoder().encode(raw).length > MAX_BYTES) return invalid(1, 'limit_exceeded');
  const lines = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  if (lines.length > STOCK_MAX_ROWS + 1) return invalid(1, 'limit_exceeded');
  const header = csvLine(lines[0] ?? '');
  if (!header || header.length !== STOCK_HEADERS.length || !STOCK_HEADERS.every((h, i) => header[i] === h)) return invalid(1, 'invalid_header');
  if (lines.length < 2) return invalid(2, 'empty_import');
  const rows: StockRow[] = [], issues: StockIssue[] = [];
  const skus = new Set<string>(), products = new Set<string>();
  for (let i = 1; i < lines.length; i++) {
    const cells = csvLine(lines[i]);
    const row = i + 1;
    if (!cells || cells.length !== STOCK_HEADERS.length) { issues.push({ row, code: 'invalid_csv' }); continue; }
    const sku = text(cells[0], 64)?.toUpperCase();
    const medicineName = text(cells[1], 160), packSize = text(cells[2], 80);
    const quantity = integer(cells[3]), mrpPaise = paise(cells[4]), pricePaise = paise(cells[5]);
    if (!sku || !/^[A-Z0-9][A-Z0-9._-]{0,63}$/.test(sku) || !medicineName || !packSize || quantity === null || mrpPaise === null || pricePaise === null) {
      issues.push({ row, code: 'invalid_field' }); continue;
    }
    if (pricePaise > mrpPaise) { issues.push({ row, code: 'price_above_mrp' }); continue; }
    const product = JSON.stringify([medicineName.toLowerCase(), packSize.toLowerCase()]);
    if (skus.has(sku)) { issues.push({ row, code: 'duplicate_sku' }); continue; }
    if (products.has(product)) { issues.push({ row, code: 'possible_duplicate_product' }); continue; }
    skus.add(sku); products.add(product);
    rows.push({ sku, medicineName, packSize, quantity, mrpPaise, pricePaise });
  }
  return issues.length ? { state: 'invalid', issues } : { state: 'preview', rows, writeAuthorized: false };
}
