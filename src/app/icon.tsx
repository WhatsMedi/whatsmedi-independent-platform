import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { WHATSMEDI_BRAND_ASSETS } from '@/whatsmedi/website/brand-assets';

export const runtime = 'nodejs';
export const dynamic = 'force-static';
export const size = { width: 512, height: 512 };
export const contentType = 'image/png';

// Serve the existing approved derivative verbatim. No generated replacement
// and no relative image URL that the image renderer cannot resolve.
export default async function Icon() {
  const bytes = await readFile(path.join(process.cwd(), 'public', WHATSMEDI_BRAND_ASSETS.faviconSymbol));
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': contentType } });
}
