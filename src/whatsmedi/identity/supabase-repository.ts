import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { createWhatsMediId } from '../types'
import type {
  IdentitySource,
  IdentityStatus,
  Person,
  WhatsAppIdentity,
  WacrmContactMapping,
  WacrmContactInput,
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

function toMapping(row: ContactMappingRow): WacrmContactMapping {
  return {
    id: createWhatsMediId(row.id),
    accountId: row.account_id,
    wacrmContactId: row.external_contact_id,
    personId: createWhatsMediId(row.person_id),
    whatsappIdentityId: createWhatsMediId(row.whatsapp_identity_id),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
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

  async resolveFromWacrmContact(
    input: WacrmContactInput
  ): Promise<ResolvedIdentityContext> {
    const existing = await this.findMappingByWacrmContactId(input.accountId, input.wacrmContactId)
    if (existing) {
      const person = await this.findPersonById(existing.personId)
      const identity = await this.findWhatsAppIdentity(input.accountId, existing.whatsappIdentityId)
      if (!person || !identity) throw new SupabaseIdentityRepositoryError('resolving contact identity', { message: 'owned mapping is inconsistent' })
      return { person, whatsappIdentity: identity, mapping: existing, isNewPerson: false }
    }

    const phone = input.phoneNormalized ?? input.phone
    const identity = input.waUserId
      ? await this.findIdentityByUserId(input.accountId, input.waUserId)
      : await this.findIdentityByPhone(input.accountId, phone)
    let person: Person
    let whatsappIdentity: WhatsAppIdentity
    let isNewPerson = false
    if (identity) {
      const existingPerson = await this.findPersonById(identity.personId)
      if (!existingPerson) throw new SupabaseIdentityRepositoryError('resolving contact identity', { message: 'owned identity person is missing' })
      person = existingPerson
      whatsappIdentity = identity
    } else {
      const personResult = await this.supabase.from('whatsmedi_persons').insert({ display_name: input.name?.trim() || null }).select('*').single()
      if (personResult.error || !personResult.data) throw new SupabaseIdentityRepositoryError('creating person', personResult.error ?? { message: 'person was not returned' })
      person = toPerson(personResult.data as PersonRow)
      const identityResult = await this.supabase.from('whatsmedi_whatsapp_identities').insert({ account_id: input.accountId, person_id: person.id, phone_number: phone, whatsapp_user_id: input.waUserId ?? null, status: 'active', source: input.source ?? 'whatsapp' }).select('*').single()
      if (identityResult.error || !identityResult.data) throw new SupabaseIdentityRepositoryError('creating channel identity', identityResult.error ?? { message: 'identity was not returned' })
      whatsappIdentity = toWhatsAppIdentity(identityResult.data as WhatsAppIdentityRow)
      isNewPerson = true
    }

    const mappingResult = await this.supabase.from('whatsmedi_contact_mappings').insert({ account_id: input.accountId, external_contact_id: input.wacrmContactId, person_id: person.id, whatsapp_identity_id: whatsappIdentity.id, provenance: { source: input.source ?? 'whatsapp' } }).select('*').single()
    if (mappingResult.error || !mappingResult.data) throw new SupabaseIdentityRepositoryError('creating owned contact mapping', mappingResult.error ?? { message: 'mapping was not returned' })
    return { person, whatsappIdentity, mapping: toMapping(mappingResult.data as ContactMappingRow), isNewPerson }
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

  async findMappingByWacrmContactId(
    accountId: string,
    wacrmContactId: string
  ): Promise<WacrmContactMapping | null> {
    const { data, error } = await this.supabase
      .from('whatsmedi_contact_mappings')
      .select('*')
      .eq('account_id', accountId)
      .eq('external_contact_id', wacrmContactId)
      .maybeSingle()

    if (error) throw new SupabaseIdentityRepositoryError('finding contact mapping', error)
    return data ? toMapping(data as ContactMappingRow) : null
  }

  async findMappingByPersonId(
    accountId: string,
    personId: string
  ): Promise<WacrmContactMapping | null> {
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

