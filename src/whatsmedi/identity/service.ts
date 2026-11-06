import type { IdentityRepository } from './repository'
import type {
  PersonId,
  ExternalContactMapping,
  ExternalContactInput,
  ResolvedIdentityContext,
} from './types'

/**
 * Strips all non-digit characters to yield canonical digits-only phone numbers.
 * Matches the platform's canonical phone normalization behavior.
 */
export function normalizePhoneNumber(raw: string | null | undefined): string {
  if (!raw) return ''
  return raw.replace(/\D/g, '')
}

/**
 * Trims and validates WhatsApp Business-Scoped User ID (BSUID).
 */
export function normalizeWhatsAppUserId(raw: string | null | undefined): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (!/^[A-Za-z]{2}\.(?:ENT\.)?[A-Za-z0-9]{4,}$/.test(trimmed)) {
    throw new Error('WhatsApp user ID must be a valid BSUID')
  }
  return trimmed
}

export class IdentityService {
  constructor(private readonly repo: IdentityRepository) {}

  /**
   * WhatsMedi-owned canonical entry point for channel identity resolution.
   * The legacy method below remains as a compatibility shim for historical
   * fixtures only; runtime callers should use this boundary.
   */
  async resolveWhatsMediContact(
    input: ExternalContactInput
  ): Promise<ResolvedIdentityContext> {
    return this.resolveFromExternalContact(input)
  }

  async getMappingByExternalContactId(
    accountId: string,
    externalContactId: string
  ): Promise<ExternalContactMapping | null> {
    return this.repo.findMappingByExternalContactId(accountId, externalContactId)
  }

  /**
   * Resolves or provisions a canonical Person and WhatsAppIdentity
   * for a given external contact within an account context.
   *
   * Invariants enforced:
   * 1. Resolution is strictly account-scoped — zero cross-account identity disclosure.
   * 2. Idempotent: repeated lookups with the same external contact resolve the existing mapping.
   * 3. Channels discovered within the account are deduplicated without leaking to other accounts.
   * 4. Family sharing and multiple-person-per-WhatsApp-identity are NOT implemented in Phase 1
   *    and are reserved for a future governed relationship model (Phase 1 maintains 1:1 identity).
   */
  async resolveFromExternalContact(
    input: ExternalContactInput
  ): Promise<ResolvedIdentityContext> {
    const accountId = input.accountId?.trim()
    const externalContactId = (input.externalContactId ?? input.wacrmContactId)?.trim()

    if (!accountId) {
      throw new Error('accountId is required for identity resolution')
    }
    if (!externalContactId) {
      throw new Error('externalContactId is required for identity resolution')
    }

    const phoneNumber = normalizePhoneNumber(input.phoneNormalized || input.phone)
    const whatsappUserId = normalizeWhatsAppUserId(input.waUserId)

    if (!phoneNumber && !whatsappUserId) {
      throw new Error(
        'Contact must have either a valid phone number or WhatsApp user ID'
      )
    }

    return this.repo.resolveFromExternalContact({
      accountId,
      externalContactId,
      phone: phoneNumber,
      phoneNormalized: phoneNumber,
      waUserId: whatsappUserId,
      name: input.name?.trim() || null,
      source: input.source ?? 'whatsapp',
    })
  }

  /** @deprecated Archived fixture compatibility only; runtime uses resolveFromExternalContact. */
  async resolveFromWacrmContact(input: import('./types').WacrmContactInput) {
    return this.resolveFromExternalContact({ ...input, externalContactId: input.externalContactId ?? input.wacrmContactId ?? '' })
  }

  async getPersonById(personId: PersonId) {
    return this.repo.findPersonById(personId)
  }

  /** @deprecated Archived fixture compatibility only. */
  async getMappingByWacrmContactId(accountId: string, contactId: string) {
    return this.getMappingByExternalContactId(accountId, contactId)
  }

}
