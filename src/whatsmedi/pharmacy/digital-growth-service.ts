import { isAccountAuthorization, type AccountAuthorization } from '@/whatsmedi/operations/account-authorization';
import { OperationalError } from '@/whatsmedi/operations/service';

export const DIGITAL_GROWTH_SERVICES = [
  'local_presence',
  'customer_enquiries',
  'business_hours',
] as const;
export type DigitalGrowthServiceName = (typeof DIGITAL_GROWTH_SERVICES)[number];
export const DIGITAL_GROWTH_ACTIONS = ['status', 'configure', 'private_link', 'pause', 'offboard'] as const;
export type DigitalGrowthAction = (typeof DIGITAL_GROWTH_ACTIONS)[number];

export interface PharmacyGrowthProfile {
  accountId: string;
  providerId: string;
  providerType: string;
  privatePresencePath: string;
  verificationStatus: string;
  lifecycleState: string;
  publicListingEnabled: boolean;
  regulatedServicesEnabled: boolean;
}
export interface DigitalGrowthSettings {
  enabledServices: DigitalGrowthServiceName[];
  businessHours: string | null;
  profileSummary: string | null;
}
export interface DigitalGrowthStore {
  read(profile: PharmacyGrowthProfile): Promise<DigitalGrowthSettings | null>;
  save(profile: PharmacyGrowthProfile, settings: DigitalGrowthSettings, correlationId: string): Promise<void>;
  pause(profile: PharmacyGrowthProfile, correlationId: string, reason: string): Promise<void>;
}

function reject(message: string, code = '42501'): never {
  throw new OperationalError(message, code);
}
function requirePharmacy(actor: AccountAuthorization, profile: PharmacyGrowthProfile) {
  if (!isAccountAuthorization(actor)) reject('Application authorization required');
  if (profile.accountId !== actor.accountId) reject('Cross-account access denied');
  if (profile.providerType !== 'PHARMACY') reject('Pharmacy provider required', '22023');
}
function requireEligible(profile: PharmacyGrowthProfile) {
  if (profile.verificationStatus !== 'verified') reject('Independent pharmacy verification required');
  if (profile.lifecycleState === 'paused') reject('Paused pharmacy cannot operate');
  if (profile.publicListingEnabled || profile.regulatedServicesEnabled) reject('Digital-growth adapter cannot alter public or regulated-service gates');
}
function cleanSettings(input: unknown): DigitalGrowthSettings {
  if (typeof input !== 'object' || input === null) reject('Digital-growth settings required', '22023');
  const value = input as Record<string, unknown>;
  const enabled = value.enabledServices;
  if (!Array.isArray(enabled) || !enabled.every((service) => typeof service === 'string' && DIGITAL_GROWTH_SERVICES.includes(service as DigitalGrowthServiceName)))
    reject('Unsupported digital-growth service', '22023');
  if (new Set(enabled).size !== enabled.length) reject('Duplicate digital-growth service', '22023');
  const text = (field: 'businessHours' | 'profileSummary') => {
    const candidate = value[field];
    if (candidate == null || candidate === '') return null;
    if (typeof candidate !== 'string' || candidate.trim().length > (field === 'profileSummary' ? 280 : 120)) reject(`Invalid ${field}`, '22023');
    return candidate.trim();
  };
  return { enabledServices: [...enabled] as DigitalGrowthServiceName[], businessHours: text('businessHours'), profileSummary: text('profileSummary') };
}

export type PrivateStorefrontPreview =
  | { state: 'unavailable'; reason: 'verification_required' | 'lifecycle_unavailable' | 'release_gate_conflict' | 'settings_not_saved' | 'local_presence_disabled' }
  | { state: 'private_preview'; businessHours: string | null; profileSummary: string | null; publicListingEnabled: false };

/** Read-only preview of saved settings. No public route, URL or credential claim. */
export function privateStorefrontPreview(profile: PharmacyGrowthProfile, settings: DigitalGrowthSettings | null): PrivateStorefrontPreview {
  if (profile.publicListingEnabled !== false || profile.regulatedServicesEnabled !== false)
    return { state: 'unavailable', reason: 'release_gate_conflict' };
  if (profile.verificationStatus !== 'verified')
    return { state: 'unavailable', reason: 'verification_required' };
  if (profile.lifecycleState !== 'pending_review')
    return { state: 'unavailable', reason: 'lifecycle_unavailable' };
  if (!settings) return { state: 'unavailable', reason: 'settings_not_saved' };
  if (!settings.enabledServices.includes('local_presence'))
    return { state: 'unavailable', reason: 'local_presence_disabled' };
  return { state: 'private_preview', businessHours: settings.businessHours, profileSummary: settings.profileSummary, publicListingEnabled: false };
}

/**
 * A bounded adapter over universal activation state. It owns no identity,
 * credential, care, order, payment, messaging, or public-listing state.
 */
export class DigitalGrowthService {
  constructor(private readonly store: DigitalGrowthStore, private readonly privateOrigin: string) {}

  private profileLink() {
    const origin = new URL(this.privateOrigin);
    const localhost = ['localhost', '127.0.0.1'].includes(origin.hostname);
    if (origin.protocol !== 'https:' && !(origin.protocol === 'http:' && localhost)) reject('Trusted private partner origin required', '22023');
    return new URL('/pharmacy/partner', origin).href;
  }
  private project(profile: PharmacyGrowthProfile, settings: DigitalGrowthSettings | null) {
    if (profile.publicListingEnabled !== false || profile.regulatedServicesEnabled !== false)
      reject('Digital-growth adapter cannot represent conflicting release gates');
    return {
      providerId: profile.providerId,
      privatePresencePath: profile.privatePresencePath,
      privateProfileUrl: this.profileLink(),
      requiresAuthentication: true,
      publicListingEnabled: false,
      regulatedServicesEnabled: false,
      settings: settings ?? { enabledServices: [], businessHours: null, profileSummary: null },
      storefrontPreview: privateStorefrontPreview(profile, settings),
      metrics: { status: 'not_measured_without_authoritative_events' as const },
    };
  }
  async status(actor: AccountAuthorization, profile: PharmacyGrowthProfile) {
    requirePharmacy(actor, profile);
    return this.project(profile, await this.store.read(profile));
  }
  async privateLink(actor: AccountAuthorization, profile: PharmacyGrowthProfile) {
    requirePharmacy(actor, profile);
    requireEligible(profile);
    return { privateProfileUrl: this.profileLink(), requiresAuthentication: true, publicListingEnabled: false };
  }
  async configure(actor: AccountAuthorization, profile: PharmacyGrowthProfile, input: unknown, correlationId: string) {
    requirePharmacy(actor, profile);
    requireEligible(profile);
    const settings = cleanSettings(input);
    await this.store.save(profile, settings, correlationId);
    return this.project(profile, settings);
  }
  async pause(actor: AccountAuthorization, profile: PharmacyGrowthProfile, correlationId: string, reason: string) {
    requirePharmacy(actor, profile);
    if (typeof reason !== 'string' || reason.trim().length < 3 || reason.trim().length > 280) reject('Pause reason required', '22023');
    await this.store.pause(profile, correlationId, reason.trim());
    return { providerId: profile.providerId, lifecycleState: 'paused', publicListingEnabled: false, regulatedServicesEnabled: false, auditAction: 'pharmacy.digital_growth.paused' };
  }
  async offboard(actor: AccountAuthorization, profile: PharmacyGrowthProfile, correlationId: string, reason: string) {
    const result = await this.pause(actor, profile, correlationId, reason);
    return { ...result, offboarding: 'non_destructive_pause', auditAction: 'pharmacy.digital_growth.offboarded' };
  }
}

export function profileFromActivation(status: Record<string, unknown>): PharmacyGrowthProfile {
  const text = (key: string) => status[key];
  if (!['provider_id', 'provider_type', 'private_presence_path', 'verification_status', 'lifecycle_state'].every((key) => typeof text(key) === 'string'))
    reject('Provider activation profile unavailable', '42501');
  // Missing or malformed release flags are not evidence that a gate is closed.
  if (typeof text('public_listing_enabled') !== 'boolean' || typeof text('regulated_services_enabled') !== 'boolean')
    reject('Explicit pharmacy release gate evidence required');
  return {
    accountId: '', // The trusted route fills this from AccountAuthorization, never from database projection input.
    providerId: text('provider_id') as string,
    providerType: text('provider_type') as string,
    privatePresencePath: text('private_presence_path') as string,
    verificationStatus: text('verification_status') as string,
    lifecycleState: text('lifecycle_state') as string,
    publicListingEnabled: text('public_listing_enabled') === true,
    regulatedServicesEnabled: text('regulated_services_enabled') === true,
  };
}
