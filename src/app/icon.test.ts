import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import Icon from './icon';
describe('approved canonical favicon', () => {
  it('serves exactly the locked deployment brand asset instead of a generated template glyph', async () => {
    const bytes = await readFile('public/brand/favicon/favicon-32x32.png');
    const response = await Icon();
    expect(response.headers.get('Content-Type')).toBe('image/png');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array(bytes));
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('c6cacffa5b53ef3a66b6aa306f92a912f7f2f47f29e198d9c7359b6383bbae1a');
  });
});
