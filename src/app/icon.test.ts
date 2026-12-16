import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import Icon, { size } from './icon';
import { WHATSMEDI_BRAND_ASSETS } from '@/whatsmedi/website/brand-assets';
describe('approved canonical favicon', () => {
  it('serves exactly the locked deployment brand asset instead of a generated template glyph', async () => {
    const bytes = await readFile('public/brand/favicon/favicon-32x32.png');
    const approvedDerivative = await readFile('public' + WHATSMEDI_BRAND_ASSETS.faviconSymbol);
    const response = await Icon();
    expect(response.headers.get('Content-Type')).toBe('image/png');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array(approvedDerivative));
    expect(size).toEqual({ width: 512, height: 512 });
    expect(approvedDerivative.readUInt32BE(16)).toBe(size.width);
    expect(approvedDerivative.readUInt32BE(20)).toBe(size.height);
    // Approved asset installation: 5a26708d6baeccfa177dd3884728d3444d507681.
    // The unchanged 32px asset has Git blob 6ff543fccea7178361aed063751b322380df1da7.
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('943ae4e111c5ca5cf393af5df1faff867c7c22848d951f2188e5a35dd84e4cba');
  });
});
