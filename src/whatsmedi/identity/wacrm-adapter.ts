import type { Contact } from '@/types'
import type { IdentitySource, ExternalContactInput } from './types'

/**
 * Pure translation adapter that maps a canonical WACRM Contact record
 * into a WhatsMedi WacrmContactInput structure for identity resolution.
 *
 * Preserves core WACRM identifiers without modifying or augmenting
 * unrelated fields.
 */
export function toExternalContactInput(
  contact: Contact,
  source: IdentitySource
): ExternalContactInput {
  return {
    accountId: contact.account_id,
    externalContactId: contact.id,
    phone: contact.phone,
    phoneNormalized: contact.phone_normalized ?? null,
    waUserId: contact.wa_user_id ?? null,
    name: contact.name ?? null,
    source,
  }
}

/** @deprecated archived fixture compatibility only; use toExternalContactInput. */
export const toWacrmContactInput = toExternalContactInput
