import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { createWhatsMediId } from '../types'
import type {
  IdentitySource,
  IdentityStatus,
  Person,
  WhatsAppIdentity,
  ExternalContactMapping,
  ExternalContactInput,
  ResolvedIdentityContext,
} from './types'
import type { IdentityRepository } from './repository'

type PersonRow = {
  id: string
  display_name: string | null
  created_at: string
  updated_at: string
}

type WhatsAppIdentityRow = {
  id: string
  account_id: string
  person_id: string
  phone_number: string
  whatsapp_user_id: string | null
  status: IdentityStatus
  source: IdentitySource
  created_at: string
  updated_at: string
}

type ContactMappingRow = {
  id: string
  account_id: string
  external_contact_id: string
  person_id: string
  whatsapp_identity_id: string
  created_at: string
  updated_at: string
}

type ResolvedIdentityRow = {
  person_id: string
  person_display_name: string | null
  person_created_at: string
  person_updated_at: string
  identity_id: string
  identity_account_id: string
  identity_person_id: string
  identity_phone_number: string
  identity_whatsapp_user_id: string | null
  identity_status: IdentityStatus
  identity_source: IdentitySource
  identity_created_at: string
  identity_updated_at: string
  mapping_id: string
  mapping_account_id: string
  mapping_wacrm_contact_id: string
  mapping_person_id: string
  mapping_whatsapp_identity_id: string
  mapping_created_at: string
  mapping_updated_at: string
  is_new_person: boolean
}

export class SupabaseIdentityRepositoryError extends Error {
  constructor(operation: string, cause: { message: string }) {
    super(`WhatsMedi identity ${operation} failed: ${cause.message}`)
    this.name = 'SupabaseIdentityRepositoryError'
  }
}

function toPerson(row: PersonRow): Person {
  return {
    id: createWhatsMediId(row.id),
    displayName: row.display_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function toWhatsAppIdentity(row: WhatsAppIdentityRow): WhatsAppIdentity {
  return {
    id: createWhatsMediId(row.id),
    accountId: row.account_id,
    personId: createWhatsMediId(row.person_id),
    phoneNumber: row.phone_number,
    whatsappUserId: row.whatsapp_user_id,
    status: row.status,
    source: row.source,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function toMapping(row: ContactMappingRow): ExternalContactMapping {
  return {
    id: createWhatsMediId(row.id),
    accountId: row.account_id,
    externalContactId: row.external_contact_id,
    wacrmContactId: row.external_contact_id,
    personId: createWhatsMediId(row.person_id),
    whatsappIdentityId: createWhatsMediId(row.whatsapp_identity_id),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function toResolvedIdentity(row: ResolvedIdentityRow): ResolvedIdentityContext {
  return {
    person: toPerson({
      id: row.person_id,
      display_name: row.person_display_name,
      created_at: row.person_created_at,
      updated_at: row.person_updated_at,
    }),
    whatsappIdentity: toWhatsAppIdentity({
      id: row.identity_id,
      account_id: row.identity_account_id,
      person_id: row.identity_person_id,
      phone_number: row.identity_phone_number,
      whatsapp_user_id: row.identity_whatsapp_user_id,
      status: row.identity_status,
      source: row.identity_source,
      created_at: row.identity_created_at,
      updated_at: row.identity_updated_at,
    }),
    mapping: toMapping({
      id: row.mapping_id,
      account_id: row.mapping_account_id,
      external_contact_id: row.mapping_wacrm_contact_id,
      person_id: row.mapping_person_id,
      whatsapp_identity_id: row.mapping_whatsapp_identity_id,
      created_at: row.mapping_created_at,
      updated_at: row.mapping_updated_at,
    }),
    isNewPerson: row.is_new_person,
  }
}

/**
 * Service-side persistence adapter for the WhatsMedi identity boundary.
 *
 * This repository deliberately requires an explicitly supplied Supabase
 * client so callers control where service-role credentials are permitted.
 */
export class SupabaseIdentityRepository implements IdentityRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  /**
   * The canonical owned mapping is sufficient to resolve an established
   * channel identity. Prefer it before the historical compatibility resolver
   * so normal runtime reads do not require a legacy contact bridge.
   */
  private async resolveOwnedMapping(
    input: ExternalContactInput
  ): Promise<ResolvedIdentityContext | null> {
    const externalContactId = input.externalContactId ?? input.wacrmContactId
    if (!externalContactId) return null

    const mapping = await this.findMappingByExternalContactId(
      input.accountId,
      externalContactId
    )
    if (!mapping) return null

    const [person, whatsappIdentity] = await Promise.all([
      this.findPersonById(String(mapping.personId)),
      this.findWhatsAppIdentity(
        input.accountId,
        String(mapping.whatsappIdentityId)
      ),
    ])
    if (
      !person ||
      !whatsappIdentity ||
      whatsappIdentity.personId !== mapping.personId
    ) {
      throw new SupabaseIdentityRepositoryError('reading owned contact mapping', {
        message: 'identity mapping is inconsistent',
      })
    }

    const phoneNumber = input.phoneNormalized ?? input.phone
    if (
      phoneNumber &&
      whatsappIdentity.phoneNumber &&
      whatsappIdentity.phoneNumber !== phoneNumber
    ) {
      throw new SupabaseIdentityRepositoryError('reading owned contact mapping', {
        message: 'phone number does not match the established identity',
      })
    }
    if (
      input.waUserId &&
      whatsappIdentity.whatsappUserId &&
      whatsappIdentity.whatsappUserId !== input.waUserId
    ) {
      throw new SupabaseIdentityRepositoryError('reading owned contact mapping', {
        message: 'WhatsApp user ID does not match the established identity',
      })
    }

    return { person, whatsappIdentity, mapping, isNewPerson: false }
  }

  async resolveFromExternalContact(
    input: ExternalContactInput
  ): Promise<ResolvedIdentityContext> {
    const owned = await this.resolveOwnedMapping(input)
    if (owned) return owned

    const phone = input.phoneNormalized ?? input.phone
    const { data, error } = await this.supabase.rpc('resolve_whatsmedi_identity', {
      p_account_id: input.accountId,
      // The hosted function parameter remains migration-compatibility-only;
      // no external WACRM service is contacted by this adapter.
      p_wacrm_contact_id: input.externalContactId ?? input.wacrmContactId,
      p_phone_number: phone,
      p_whatsapp_user_id: input.waUserId ?? null,
      p_display_name: input.name?.trim() || null,
      p_source: input.source ?? 'whatsapp',
    }).single()
    if (error || !data) {
      throw new SupabaseIdentityRepositoryError('resolving contact identity', error ?? { message: 'identity was not returned' })
    }
    return toResolvedIdentity(data as ResolvedIdentityRow)
  }

  private async findIdentityByPhone(accountId: string, phoneNumber: string): Promise<WhatsAppIdentity | null> {
    const { data, error } = await this.supabase.from('whatsmedi_whatsapp_identities').select('*').eq('account_id', accountId).eq('phone_number', phoneNumber).maybeSingle()
    if (error) throw new SupabaseIdentityRepositoryError('finding channel identity', error)
    return data ? toWhatsAppIdentity(data as WhatsAppIdentityRow) : null
  }

  private async findIdentityByUserId(accountId: string, whatsappUserId: string): Promise<WhatsAppIdentity | null> {
    const { data, error } = await this.supabase.from('whatsmedi_whatsapp_identities').select('*').eq('account_id', accountId).eq('whatsapp_user_id', whatsappUserId).maybeSingle()
    if (error) throw new SupabaseIdentityRepositoryError('finding channel identity', error)
    return data ? toWhatsAppIdentity(data as WhatsAppIdentityRow) : null
  }

  private async findWhatsAppIdentity(accountId: string, identityId: string): Promise<WhatsAppIdentity | null> {
    const { data, error } = await this.supabase.from('whatsmedi_whatsapp_identities').select('*').eq('account_id', accountId).eq('id', identityId).maybeSingle()
    if (error) throw new SupabaseIdentityRepositoryError('finding channel identity', error)
    return data ? toWhatsAppIdentity(data as WhatsAppIdentityRow) : null
  }

  async findMappingByExternalContactId(
    accountId: string,
    externalContactId: string
  ): Promise<ExternalContactMapping | null> {
    const { data, error } = await this.supabase
      .from('whatsmedi_contact_mappings')
      .select('*')
      .eq('account_id', accountId)
      .eq('external_contact_id', externalContactId)
      .maybeSingle()

    if (error) throw new SupabaseIdentityRepositoryError('finding contact mapping', error)
    return data ? toMapping(data as ContactMappingRow) : null
  }

  async resolveFromWacrmContact(input: import('./types').WacrmContactInput) {
    return this.resolveFromExternalContact({ ...input, externalContactId: input.externalContactId ?? input.wacrmContactId })
  }

  async findMappingByWacrmContactId(accountId: string, contactId: string) {
    return this.findMappingByExternalContactId(accountId, contactId)
  }

  async findMappingByPersonId(
    accountId: string,
    personId: string
  ): Promise<ExternalContactMapping | null> {
    const { data, error } = await this.supabase
      .from('whatsmedi_contact_mappings')
      .select('*')
      .eq('account_id', accountId)
      .eq('person_id', personId)
      .maybeSingle()

    if (error) {
      throw new SupabaseIdentityRepositoryError(
        'finding person contact mapping',
        error
      )
    }

    return data ? toMapping(data as ContactMappingRow) : null
  }
  async findPersonById(personId: string): Promise<Person | null> {
    const { data, error } = await this.supabase
      .from('whatsmedi_persons')
      .select('*')
      .eq('id', personId)
      .maybeSingle()

    if (error) throw new SupabaseIdentityRepositoryError('finding person', error)
    return data ? toPerson(data as PersonRow) : null
  }

}

/** Creates a service-role repository for server-only identity provisioning. */
export function createServiceRoleIdentityRepository(): SupabaseIdentityRepository {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !serviceRoleKey) {
    throw new Error(
      'NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for WhatsMedi identity persistence'
    )
  }

  return new SupabaseIdentityRepository(
    createClient(url, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    })
  )
}

