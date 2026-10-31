import type { SupabaseClient } from '@supabase/supabase-js';
import type { Actor } from './types';
import { requireSessionAssurance } from '@/lib/auth/assurance';

const authorized = new WeakSet<object>();
export interface PharmacyAuthorization {
  readonly actor: Actor;
  readonly assuranceLevel: 'aal1' | 'aal2';
}
export class PharmacyPersistenceError extends Error {
  constructor(
    message: string,
    readonly code: string
  ) {
    super(message);
  }
}

/** Session verification precedes service-role use. No caller user/role/account is trusted. */
export async function authorizePharmacy(
  session: SupabaseClient,
  server: SupabaseClient,
  pharmacyId: string,
  boundary: 'domain' | 'programme' = 'domain'
): Promise<PharmacyAuthorization> {
  const {
    data: { user },
    error: sessionError,
  } = await session.auth.getUser();
  if (sessionError || !user)
    throw new PharmacyPersistenceError('Authenticated session required', '401');
  const { data, error } = await server.rpc(
    boundary === 'programme'
      ? 'whatsmedi_pharmacy_programme_actor'
      : 'whatsmedi_pharmacy_actor',
    {
      p_pharmacy: pharmacyId,
      p_actor: user.id,
    }
  );
  if (error) throw new PharmacyPersistenceError(error.message, error.code);
  let assuranceLevel: 'aal1' | 'aal2' = 'aal1';
  if (['admin', 'owner', 'pharmacist'].includes(data.role)) {
    await requireSessionAssurance(session);
    assuranceLevel = 'aal2';
  }
  const authorization = Object.freeze({
    actor: Object.freeze(data as Actor),
    assuranceLevel,
  });
  authorized.add(authorization);
  return authorization;
}

/** G1 provisioning reuses canonical provider provisioning; account comes from authenticated profile. */
export async function provisionPharmacy(
  session: SupabaseClient,
  server: SupabaseClient,
  key: string,
  input: { name: string; slug: string; localityCode: string }
) {
  const {
    data: { user },
    error: sessionError,
  } = await session.auth.getUser();
  if (sessionError || !user)
    throw new PharmacyPersistenceError('Authenticated session required', '401');
  await requireSessionAssurance(session);
  const { data, error } = await server.rpc('whatsmedi_pharmacy_operate', {
    p_pharmacy: null,
    p_actor: user.id,
    p_key: key,
    p_operation: 'provision',
    p_payload: input,
  });
  if (error) throw new PharmacyPersistenceError(error.message, error.code);
  return data as {
    pharmacyId: string;
    partnerId: string;
    url: string;
    qrId: string;
  };
}

export type PharmacyOperation =
  | 'member'
  | 'credential'
  | 'assignment'
  | 'document'
  | 'verify'
  | 'live'
  | 'customer'
  | 'consent'
  | 'rule'
  | 'profile'
  | 'support'
  | 'create'
  | 'request'
  | 'quote'
  | 'approve'
  | 'convert'
  | 'order'
  | 'reorder'
  | 'reorder-evidence';

/** Customer bootstrap uses verified Auth mobile + canonical identity resolution, never a caller person/role grant. */
export async function registerPharmacyCustomer(
  session: SupabaseClient,
  server: SupabaseClient,
  pharmacyId: string,
  key: string,
  input: { name: string; personId?: string; relationship?: string }
) {
  const {
    data: { user },
    error: sessionError,
  } = await session.auth.getUser();
  if (sessionError || !user)
    throw new PharmacyPersistenceError('Authenticated session required', '401');
  const { data, error } = await server.rpc('whatsmedi_pharmacy_operate', {
    p_pharmacy: pharmacyId,
    p_actor: user.id,
    p_key: key,
    p_operation: 'customer',
    p_payload: input,
  });
  if (error) throw new PharmacyPersistenceError(error.message, error.code);
  return data as { personId: string; pharmacyId: string };
}

/** Database owns the atomic workflow, persisted authority, audit and replay decision. */
export class PersistentPharmacyService {
  constructor(private readonly server: SupabaseClient) {}
  private actor(context: PharmacyAuthorization) {
    if (!authorized.has(context))
      throw new PharmacyPersistenceError(
        'Verified Pharmacy authorization required',
        '42501'
      );
    return context.actor;
  }
  async execute(
    context: PharmacyAuthorization,
    key: string,
    operation: PharmacyOperation,
    payload: Record<string, unknown>
  ) {
    const actor = this.actor(context);
    const { data, error } = await this.server.rpc(
      'whatsmedi_pharmacy_operate',
      {
        p_pharmacy: actor.pharmacyId,
        p_actor: actor.id,
        p_key: key,
        p_operation: operation,
        p_payload: payload,
      }
    );
    if (error) throw new PharmacyPersistenceError(error.message, error.code);
    return data as Record<string, string>;
  }
  async read(context: PharmacyAuthorization, personId?: string) {
    const actor = this.actor(context);
    const { data, error } = await this.server.rpc('whatsmedi_pharmacy_read', {
      p_pharmacy: actor.pharmacyId,
      p_actor: actor.id,
      p_person: personId ?? null,
    });
    if (error) throw new PharmacyPersistenceError(error.message, error.code);
    return data as Record<string, unknown>;
  }
  async programme(
    context: PharmacyAuthorization,
    key: string,
    operation: string,
    payload: Record<string, unknown>
  ) {
    const actor = this.actor(context);
    const { data, error } = await this.server.rpc(
      'whatsmedi_pharmacy_programme',
      {
        p_pharmacy: actor.pharmacyId,
        p_actor: actor.id,
        p_key: key,
        p_operation: operation,
        p_payload: { ...payload, _serverAal: context.assuranceLevel },
      }
    );
    if (error) throw new PharmacyPersistenceError(error.message, error.code);
    return data as Record<string, string>;
  }
  async programmeRead(context: PharmacyAuthorization, personId?: string) {
    const actor = this.actor(context);
    const { data, error } = await this.server.rpc(
      'whatsmedi_pharmacy_family_read',
      {
        p_pharmacy: actor.pharmacyId,
        p_actor: actor.id,
        p_person: personId ?? null,
        p_aal: context.assuranceLevel,
      }
    );
    if (error) throw new PharmacyPersistenceError(error.message, error.code);
    return data as Record<string, unknown>;
  }
  async familyGrant(
    context: PharmacyAuthorization,
    key: string,
    payload: Record<string, unknown>
  ) {
    const actor = this.actor(context);
    const { data, error } = await this.server.rpc(
      'whatsmedi_pharmacy_family_grant',
      {
        p_pharmacy: actor.pharmacyId,
        p_actor: actor.id,
        p_key: key,
        p_person: payload.personId,
        p_caregiver: payload.caregiverId,
        p_relationship: payload.relationship,
        p_expires: payload.expiresAt ?? null,
      }
    );
    if (error) throw new PharmacyPersistenceError(error.message, error.code);
    return data;
  }
  async familyRevoke(
    context: PharmacyAuthorization,
    key: string,
    payload: Record<string, unknown>
  ) {
    const actor = this.actor(context);
    const { data, error } = await this.server.rpc(
      'whatsmedi_pharmacy_family_revoke',
      {
        p_pharmacy: actor.pharmacyId,
        p_actor: actor.id,
        p_key: key,
        p_person: payload.personId,
        p_caregiver: payload.caregiverId,
      }
    );
    if (error) throw new PharmacyPersistenceError(error.message, error.code);
    return data;
  }
}
