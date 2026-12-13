import { supabaseAdmin } from '@/lib/flows/admin-client';
import { OperationalError } from './service';

export const PROVIDER_CREDENTIAL_BUCKET = 'provider-credentials-private';

/** A deliberately narrow private-object contract; the browser never receives storage credentials. */
export interface ProviderCredentialStorage {
  upload(key: string, bytes: Uint8Array, mime: string): Promise<void>;
  download(key: string): Promise<Uint8Array>;
  remove(key: string): Promise<void>;
}

function isApprovedDevelopmentStorage() {
  if (process.env.WHATSMEDI_PROVIDER_CREDENTIAL_STORAGE_MODE !== 'development')
    return false;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return false;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || /(^|[.-])(dev|test|staging)([.-]|$)/.test(host);
  } catch {
    return false;
  }
}

/**
 * Production storage is intentionally unavailable through this development
 * path. A named, non-production target and explicit opt-in are both required.
 */
export function providerCredentialStorage(): ProviderCredentialStorage {
  if (!isApprovedDevelopmentStorage())
    throw new OperationalError('Private credential storage is not configured for an approved development environment', 'P0001');
  return privateStorage();
}

/** Dedicated WPN fixture path. Generic storage permissions are unchanged. */
export function wpnPreviewCredentialStorage(): ProviderCredentialStorage {
  if (process.env.VERCEL_ENV !== 'preview' ||
      process.env.WHATSMEDI_WPN_PRIVATE_DRAFTS_ENABLED !== 'true' ||
      process.env.WHATSMEDI_WPN_CREDENTIAL_FIXTURES_ENABLED !== 'true' ||
      process.env.NEXT_PUBLIC_SUPABASE_URL !== 'https://kcwfjvyjpypysxqznqnc.supabase.co')
    throw new OperationalError('WPN credential fixtures are disabled', 'P0001');
  return privateStorage();
}

function privateStorage(): ProviderCredentialStorage {
  const storage = supabaseAdmin().storage.from(PROVIDER_CREDENTIAL_BUCKET);
  return {
    async upload(key, bytes, mime) {
      const { error } = await storage.upload(key, bytes, {
        contentType: mime,
        upsert: false,
      });
      if (error) throw new OperationalError(error.message, error.statusCode ?? 'P0001');
    },
    async download(key) {
      const { data, error } = await storage.download(key);
      if (error || !data) throw new OperationalError(error?.message ?? 'Credential object unavailable', error?.statusCode ?? 'P0001');
      return new Uint8Array(await data.arrayBuffer());
    },
    async remove(key) {
      const { error } = await storage.remove([key]);
      if (error) throw new OperationalError(error.message, error.statusCode ?? 'P0001');
    },
  };
}
