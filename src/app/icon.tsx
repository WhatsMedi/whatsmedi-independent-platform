import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Original approved favicon, recovered byte-for-byte from the locked deployment. */
export const runtime = 'nodejs';
export const size = { width: 32, height: 32 };
export const contentType = 'image/png';
export default async function Icon() {
  const bytes = await readFile(join(process.cwd(), 'public/brand/favicon/favicon-32x32.png'));
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': contentType } });
}
