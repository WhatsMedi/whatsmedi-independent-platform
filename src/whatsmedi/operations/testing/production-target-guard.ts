const productionRef = 'tyaittqixrzufrqbppqb';
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

export function assertIsolatedTestTarget(env: Record<string, string | undefined> = process.env) {
  const urlValue = env.NEXT_PUBLIC_SUPABASE_URL;
  if (!urlValue) throw new Error('E2E target unavailable; refusing fixture execution');
  const values = [urlValue, env.DATABASE_URL, env.SUPABASE_DB_URL,
    env.GATE7_ISOLATED_SUPABASE_PROJECT_REF, env.SUPABASE_PROJECT_REF];
  if (values.some(value => value?.toLowerCase().includes(productionRef))) {
    throw new Error('Production E2E target forbidden; no fixture execution');
  }
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (key?.split('.').length === 3) {
    try {
      const claims = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8'));
      if (String(claims.ref).toLowerCase() === productionRef) {
        throw new Error('Production E2E credential forbidden');
      }
    } catch (error) {
      if (error instanceof Error && error.message === 'Production E2E credential forbidden') throw error;
      throw new Error('Unverifiable E2E credential; refusing fixture execution');
    }
  }
  let url: URL;
  try { url = new URL(urlValue); } catch { throw new Error('Invalid E2E target'); }
  if (url.username || url.password || !['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid E2E target');
  const explicitRef = env.GATE7_ISOLATED_SUPABASE_PROJECT_REF;
  if (!localHosts.has(url.hostname) && !url.hostname.endsWith('.invalid') &&
    !(explicitRef && /^[a-z0-9]{20}$/.test(explicitRef) && url.hostname === `${explicitRef}.supabase.co` && url.protocol === 'https:')) {
    throw new Error('Unapproved remote E2E target; isolated project declaration required');
  }
  for (const databaseUrl of [env.DATABASE_URL, env.SUPABASE_DB_URL]) {
    if (!databaseUrl) continue;
    let database: URL;
    try { database = new URL(databaseUrl); } catch { throw new Error('Invalid E2E database target'); }
    if (!localHosts.has(database.hostname)) throw new Error('Remote E2E database forbidden');
  }
}
