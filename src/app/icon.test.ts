import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import Icon, { size } from './icon';
import { WHATSMEDI_BRAND_ASSETS } from '@/whatsmedi/website/brand-assets';

describe('approved canonical favicon', () => {
  it('serves the canonical high-resolution symbol verbatim and declares its true PNG dimensions', async () => {
    expect(WHATSMEDI_BRAND_ASSETS.faviconSymbol).toBe('/brand/icon/whatsmedi-symbol-square-transparent-512.png');
    const bytes = await readFile('public/brand/icon/whatsmedi-symbol-square-transparent-512.png');
    expect(bytes.subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(bytes.subarray(12,16).toString('ascii')).toBe('IHDR');
    expect({ width:bytes.readUInt32BE(16), height:bytes.readUInt32BE(20) }).toEqual({ width:512, height:512 });
    expect(size).toEqual({ width:512, height:512 });
    const response = await Icon();
    expect(response.headers.get('Content-Type')).toBe('image/png');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array(bytes));
  });
  it('preserves the previously locked 32px favicon asset byte-for-byte', async () => {
    const bytes = await readFile('public/brand/favicon/favicon-32x32.png');
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('c6cacffa5b53ef3a66b6aa306f92a912f7f2f47f29e198d9c7359b6383bbae1a');
  });
});
