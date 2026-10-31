export const EARLY_ACCESS_AUDIENCES = [
  'seeker',
  'clinician',
  'provider_organization',
  'developer_partner',
] as const;
export type EarlyAccessAudience = (typeof EARLY_ACCESS_AUDIENCES)[number];

export interface EarlyAccessInput {
  audience: EarlyAccessAudience;
  fullName: string;
  email: string;
  organizationName?: string;
  organizationType?: string;
  professionalRole?: string;
  contactRole?: string;
  partnerType?: string;
  marketingOptIn: boolean;
  privacyNoticeAcknowledged: true;
}

export class EarlyAccessValidationError extends Error {}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const bounded = (value: unknown, label: string, max: number, required = false) => {
  const normalized = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (required && !normalized) throw new EarlyAccessValidationError(`${label} is required`);
  if (normalized.length > max) throw new EarlyAccessValidationError(`${label} is too long`);
  return normalized || undefined;
};

export function parseEarlyAccessInput(value: unknown): EarlyAccessInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new EarlyAccessValidationError('Request body must be an object');
  }
  const body = value as Record<string, unknown>;
  if (!EARLY_ACCESS_AUDIENCES.includes(body.audience as EarlyAccessAudience)) {
    throw new EarlyAccessValidationError('Unsupported audience');
  }
  const audience = body.audience as EarlyAccessAudience;
  const fullName = bounded(body.fullName, 'Full name', 120, true)!;
  const email = bounded(body.email, 'Email', 254, true)!.toLowerCase();
  if (!EMAIL.test(email)) throw new EarlyAccessValidationError('Email is invalid');
  if (body.privacyNoticeAcknowledged !== true) {
    throw new EarlyAccessValidationError('Privacy notice acknowledgement is required');
  }
  const organizationName = bounded(body.organizationName, 'Organization name', 160);
  const organizationType = bounded(body.organizationType, 'Organization type', 80);
  const professionalRole = bounded(body.professionalRole, 'Professional role', 80);
  const contactRole = bounded(body.contactRole, 'Contact role', 80);
  const partnerType = bounded(body.partnerType, 'Partner type', 80);
  if (audience === 'clinician' && (!organizationName || !professionalRole)) {
    throw new EarlyAccessValidationError('Profession and organization name are required for clinicians');
  }
  if (audience === 'provider_organization' && (!organizationName || !organizationType || !contactRole)) {
    throw new EarlyAccessValidationError('Organization name, type, and contact role are required for provider organizations');
  }
  if (audience === 'developer_partner' && (!organizationName || !partnerType)) {
    throw new EarlyAccessValidationError('Organization or individual name and partner type are required for developer partners');
  }
  return { audience, fullName, email, organizationName, organizationType, professionalRole, contactRole, partnerType, marketingOptIn: body.marketingOptIn === true, privacyNoticeAcknowledged: true };
}

export function validIdempotencyKey(value: string | null): value is string {
  return Boolean(value && /^[A-Za-z0-9_-]{16,128}$/.test(value));
}
