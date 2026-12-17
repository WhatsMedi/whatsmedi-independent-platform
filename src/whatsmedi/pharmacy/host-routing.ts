/**
 * The B2.1 route exposes only the authenticated Partner Growth workspace.
 * It intentionally does not recreate the historical customer or control-tower
 * hosts, nor does it rewrite API, static, or public provider routes.
 */
export function pharmacyHostPath(host: string, path: string): string | null {
  if (path.startsWith('/api/') || path.startsWith('/_next/') || path.startsWith('/pharmacy') || path.startsWith('/provider') || path.includes('.'))
    return null;
  if (host === 'partner.whatsmedi.com' && (path === '/' || path === '/partner'))
    return '/pharmacy/partner';
  // Exact public interest entry; the destination retains its preview-only collection gate.
  if (host === 'pharmacy.whatsmedi.com' && path === '/join') return '/join-pharmacy';
  if (host === 'pharmacy.whatsmedi.com' && path === '/') return '/pharmacy';
  return null;
}
