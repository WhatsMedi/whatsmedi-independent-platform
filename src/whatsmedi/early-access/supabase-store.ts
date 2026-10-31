import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { EarlyAccessStore, RegistrationRecord } from './service';
import { EarlyAccessConflictError } from './service';

type RegistrationRow = {
  id: string;
  account_id: string;
  audience: RegistrationRecord['audience'];
  full_name: string;
  email_normalized: string;
  organization_name: string | null;
  organization_type: string | null;
  professional_role: string | null;
  contact_role: string | null;
  partner_type: string | null;
  privacy_notice_version: string;
  marketing_opt_in: boolean;
  idempotency_key: string;
  payload_hash: string;
  correlation_id: string;
  status: RegistrationRecord['status'];
  created_at: string;
};

const toRecord = (row: RegistrationRow): RegistrationRecord => ({
  id: row.id,
  tenantId: row.account_id,
  audience: row.audience,
  fullName: row.full_name,
  email: row.email_normalized,
  organizationName: row.organization_name ?? undefined,
  organizationType: row.organization_type ?? undefined,
  professionalRole: row.professional_role ?? undefined,
  contactRole: row.contact_role ?? undefined,
  partnerType: row.partner_type ?? undefined,
  privacyNoticeAcknowledged: true,
  marketingOptIn: row.marketing_opt_in,
  idempotencyKey: row.idempotency_key,
  payloadHash: row.payload_hash,
  correlationId: row.correlation_id,
  privacyNoticeVersion: row.privacy_notice_version,
  status: row.status,
  createdAt: row.created_at,
});

export class SupabaseEarlyAccessStore implements EarlyAccessStore {
  constructor(private readonly client: SupabaseClient) {}

  async create(record: RegistrationRecord) {
    const { error } = await this.client.from('early_access_registrations').insert({
      id: record.id,
      account_id: record.tenantId,
      audience: record.audience,
      full_name: record.fullName,
      email_normalized: record.email,
      organization_name: record.organizationName ?? null,
      organization_type: record.organizationType ?? null,
      professional_role: record.professionalRole ?? null,
      contact_role: record.contactRole ?? null,
      partner_type: record.partnerType ?? null,
      privacy_notice_version: record.privacyNoticeVersion,
      necessary_processing_accepted: true,
      marketing_opt_in: record.marketingOptIn,
      idempotency_key: record.idempotencyKey,
      payload_hash: record.payloadHash,
      correlation_id: record.correlationId,
      status: record.status,
      created_at: record.createdAt,
    });
    if (error) {
      if (error.code === '23505') throw new EarlyAccessConflictError('Duplicate registration');
      throw error;
    }
  }

  async findByIdempotency(tenantId: string, idempotencyKey: string) {
    const { data, error } = await this.client
      .from('early_access_registrations')
      .select('*')
      .eq('account_id', tenantId)
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();
    if (error) throw error;
    return data ? toRecord(data as RegistrationRow) : null;
  }

  async findByAudienceEmail(tenantId: string, audience: string, email: string) {
    const { data, error } = await this.client
      .from('early_access_registrations')
      .select('*')
      .eq('account_id', tenantId)
      .eq('audience', audience)
      .eq('email_normalized', email)
      .maybeSingle();
    if (error) throw error;
    return data ? toRecord(data as RegistrationRow) : null;
  }
}

/**
 * Early Access persistence must never be initialized with a browser key.
 * Accept both current sb_secret_ keys and legacy JWT service-role keys,
 * while rejecting publishable/anon keys before a client is constructed.
 */
export function isServerSupabaseKey(value: string): boolean {
  if (value.startsWith('sb_publishable_') || value.startsWith('sb_anon_')) return false;
  if (value.startsWith('sb_secret_')) return true;
  if (!value.startsWith('eyJ')) return false;
  try {
    const payload = JSON.parse(Buffer.from(value.split('.')[1] ?? '', 'base64url').toString('utf8')) as { role?: unknown };
    return payload.role === 'service_role';
  } catch {
    return false;
  }
}

export function configuredSupabaseEarlyAccessStore(): SupabaseEarlyAccessStore | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey || !isServerSupabaseKey(serviceKey)) return null;
  return new SupabaseEarlyAccessStore(createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  }));
}
