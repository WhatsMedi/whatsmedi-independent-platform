import type { SupabaseClient } from '@supabase/supabase-js';
import { isAccountAuthorization, type AccountAuthorization } from '../operations/account-authorization';
import { OperationalError } from '../operations/service';
import { DIGITAL_GROWTH_SERVICES, type DigitalGrowthSettings, type DigitalGrowthStore, type PharmacyGrowthProfile } from './digital-growth-service';

/** Review adapter for the existing DigitalGrowthStore contract. Not wired to
 * the HTTP route until the migration and release gates are independently approved.
 * Pause/offboard remain owned by the canonical provider lifecycle service. */
export function createDigitalGrowthPersistence(
  db: SupabaseClient,
  authority: AccountAuthorization,
): Pick<DigitalGrowthStore, 'read' | 'save'> {
  function requireScope(profile: PharmacyGrowthProfile) {
    if (!isAccountAuthorization(authority) || authority.role !== 'owner' ||
        authority.accountId !== profile.accountId || profile.providerType !== 'PHARMACY')
      throw new OperationalError('Owned pharmacy authorization required', '42501');
    if (profile.verificationStatus !== 'verified' || profile.lifecycleState !== 'pending_review' ||
        profile.publicListingEnabled !== false || profile.regulatedServicesEnabled !== false)
      throw new OperationalError('Eligible owned pharmacy required', '42501');
  }
  async function invoke(profile: PharmacyGrowthProfile, key: string, settings: DigitalGrowthSettings | null): Promise<unknown> {
    requireScope(profile);
    const { data, error } = await db.rpc('whatsmedi_pharmacy_growth_settings_op', {
      p_account: authority.accountId, p_actor: authority.userId,
      p_provider: profile.providerId, p_key: key, p_settings: settings,
    });
    if (error) {
      if (['PGRST202', '42883', '42P01'].includes(error.code))
        throw new OperationalError('Digital-growth persistence unavailable', 'P0001');
      throw new OperationalError(error.message, error.code);
    }
    return data;
  }
  return {
    async read(profile) {
      const receipt = await invoke(profile, 'read', null);
      return decodeReceipt(receipt);
    },
    async save(profile, settings, correlationId) {
      if (typeof correlationId !== 'string' || !correlationId.trim() || correlationId.length > 180)
        throw new OperationalError('Valid idempotency key required', '22023');
      const receipt = await invoke(profile, correlationId, settings);
      const saved = decodeReceipt(receipt);
      if (!saved || saved.businessHours !== settings.businessHours || saved.profileSummary !== settings.profileSummary ||
          saved.enabledServices.length !== settings.enabledServices.length ||
          saved.enabledServices.some((service, index) => service !== settings.enabledServices[index]))
        throw new OperationalError('Settings persistence receipt mismatch', 'P0001');
    },
  };
}

function decodeReceipt(receipt: unknown): DigitalGrowthSettings | null {
  if (!receipt || typeof receipt !== 'object' || !Object.prototype.hasOwnProperty.call(receipt, 'settings'))
    throw new OperationalError('Settings persistence receipt unavailable', 'P0001');
  const value = (receipt as { settings: unknown }).settings;
  if (value === null) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new OperationalError('Invalid stored pharmacy settings', 'P0001');
  const row = value as Record<string, unknown>;
  const services = row.enabledServices;
  if (Object.keys(row).length !== 3 || !Array.isArray(services) || services.length > 3 ||
      !services.every(service => DIGITAL_GROWTH_SERVICES.includes(service)) ||
      new Set(services).size !== services.length ||
      !(row.businessHours === null || (typeof row.businessHours === 'string' && row.businessHours.length <= 120)) ||
      !(row.profileSummary === null || (typeof row.profileSummary === 'string' && row.profileSummary.length <= 280)))
    throw new OperationalError('Invalid stored pharmacy settings', 'P0001');
  return { enabledServices: [...services] as DigitalGrowthSettings['enabledServices'],
    businessHours: row.businessHours, profileSummary: row.profileSummary };
}
