import type { Contact } from '@/types'
import type { IdentitySource, ExternalContactInput, WacrmContactInput } from './types'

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

/**
 * @deprecated Archived-fixture compatibility only; new runtime code must use
 * `toExternalContactInput`. Keep the legacy shape exact so archived callers
 * do not accidentally receive a new field they neither asked for nor persist.
 */
export function toWacrmContactInput(
  contact: Contact,
  source: IdentitySource,
): WacrmContactInput {
  const { externalContactId, ...input } = toExternalContactInput(contact, source)
  return { ...input, wacrmContactId: externalContactId }
}
