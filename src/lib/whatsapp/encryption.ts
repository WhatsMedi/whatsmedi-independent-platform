import crypto from 'node:crypto'

/**
 * Ciphertext formats:
 *   v2:<key-id>:<iv-hex>:<ciphertext-hex>:<tag-hex> (versioned AES-256-GCM)
 *   <iv-hex>:<ciphertext-hex>:<tag-hex>              (unversioned AES-256-GCM)
 *   <iv-hex>:<ciphertext-hex>                        (legacy AES-256-CBC)
 *
 * New writes are always versioned and use ENCRYPTION_KEY. During rotation,
 * ENCRYPTION_KEY_PREVIOUS remains available for unversioned and previous-key
 * ciphertext until the resumable database re-encryption has been verified.
 */

const GCM_IV_LENGTH = 12
const CBC_IV_LENGTH = 16
const AUTH_TAG_LENGTH = 16
const VERSION_PREFIX = 'v2'

interface KeyMaterial {
  id: string
  bytes: Buffer
}

function parseKey(value: string | undefined, name: string): KeyMaterial {
  if (!value || !/^[a-f0-9]{64}$/i.test(value)) {
    throw new Error(`${name} must be 64 hexadecimal characters`)
  }
  const normalized = value.toLowerCase()
  return {
    id: crypto.createHash('sha256').update(normalized, 'hex').digest('hex').slice(0, 16),
    bytes: Buffer.from(normalized, 'hex'),
  }
}

function getKeyring(): { active: KeyMaterial; keys: KeyMaterial[] } {
  const active = parseKey(process.env.ENCRYPTION_KEY, 'ENCRYPTION_KEY')
  const previousValue = process.env.ENCRYPTION_KEY_PREVIOUS
  const previous = previousValue
    ? parseKey(previousValue, 'ENCRYPTION_KEY_PREVIOUS')
    : undefined
  if (previous && previous.id === active.id) {
    throw new Error('ENCRYPTION_KEY_PREVIOUS must differ from ENCRYPTION_KEY')
  }
  return { active, keys: previous ? [active, previous] : [active] }
}

export function activeEncryptionKeyId(): string {
  return getKeyring().active.id
}

function encryptGcm(text: string, key: KeyMaterial, versioned: boolean): string {
  const iv = crypto.randomBytes(GCM_IV_LENGTH)
  const cipher = crypto.createCipheriv('aes-256-gcm', key.bytes, iv)
  let encrypted = cipher.update(text, 'utf8', 'hex')
  encrypted += cipher.final('hex')
  const body = `${iv.toString('hex')}:${encrypted}:${cipher.getAuthTag().toString('hex')}`
  return versioned ? `${VERSION_PREFIX}:${key.id}:${body}` : body
}

export function encrypt(text: string): string {
  const { active } = getKeyring()
  return encryptGcm(text, active, true)
}

/** Legacy envelope for an explicitly controlled rollback to the previous app format. */
export function encryptUnversionedWithActiveKey(text: string): string {
  const { active } = getKeyring()
  return encryptGcm(text, active, false)
}

function decryptGcm(ivHex: string, ciphertextHex: string, tagHex: string, key: KeyMaterial): string {
  const iv = Buffer.from(ivHex, 'hex')
  if (iv.length !== GCM_IV_LENGTH) throw new Error(`Encrypted token has unexpected GCM IV length ${iv.length}`)
  const authTag = Buffer.from(tagHex, 'hex')
  if (authTag.length !== AUTH_TAG_LENGTH) throw new Error(`Encrypted token has unexpected GCM auth-tag length ${authTag.length}`)
  const decipher = crypto.createDecipheriv('aes-256-gcm', key.bytes, iv)
  decipher.setAuthTag(authTag)
  let plaintext = decipher.update(ciphertextHex, 'hex', 'utf8')
  plaintext += decipher.final('utf8')
  return plaintext
}

function decryptLegacyCbc(ivHex: string, ciphertextHex: string, key: KeyMaterial): string {
  const iv = Buffer.from(ivHex, 'hex')
  if (iv.length !== CBC_IV_LENGTH) throw new Error(`Encrypted token has unexpected CBC IV length ${iv.length}`)
  const decipher = crypto.createDecipheriv('aes-256-cbc', key.bytes, iv)
  let plaintext = decipher.update(ciphertextHex, 'hex', 'utf8')
  plaintext += decipher.final('utf8')
  return plaintext
}

/** Decrypt only with ENCRYPTION_KEY. Used to verify re-encrypted values. */
export function decryptWithActiveKey(encryptedText: string): string {
  const { active } = getKeyring()
  const parts = encryptedText.split(':')
  if (parts.length === 5 && parts[0] === VERSION_PREFIX) {
    if (parts[1] !== active.id) throw new Error('Ciphertext is not encrypted with the active key')
    return decryptGcm(parts[2], parts[3], parts[4], active)
  }
  if (parts.length === 3) return decryptGcm(parts[0], parts[1], parts[2], active)
  if (parts.length === 2) return decryptLegacyCbc(parts[0], parts[1], active)
  throw new Error(`Encrypted token has unrecognised format (expected 1, 2 or 4 colons, got ${parts.length - 1})`)
}

export function decrypt(encryptedText: string): string {
  const { active, keys } = getKeyring()
  const parts = encryptedText.split(':')
  if (parts.length === 5 && parts[0] === VERSION_PREFIX) {
    const key = keys.find(({ id }) => id === parts[1])
    if (!key) throw new Error('Ciphertext key version is not configured')
    return decryptGcm(parts[2], parts[3], parts[4], key)
  }

  if (parts.length === 3) {
    // Legacy unversioned GCM records were written before key identifiers.
    // Try the previous key first during rotation, then the active key.
    const candidates = keys.length === 2 ? [keys[1], active] : [active]
    for (const key of candidates) {
      try {
        return decryptGcm(parts[0], parts[1], parts[2], key)
      } catch {
        // A later key may decrypt an unversioned record.
      }
    }
    throw new Error('Encrypted token could not be authenticated with configured keys')
  }

  if (parts.length === 2) {
    // CBC has no authentication tag; in rotation, try the previous key first.
    const candidates = keys.length === 2 ? [keys[1], active] : [active]
    for (const key of candidates) {
      try {
        return decryptLegacyCbc(parts[0], parts[1], key)
      } catch {
        // Continue to another configured key without exposing crypto errors.
      }
    }
    throw new Error('Legacy encrypted token could not be decrypted with configured keys')
  }

  throw new Error(`Encrypted token has unrecognised format (expected 1, 2 or 4 colons, got ${parts.length - 1})`)
}

export function isEncryptedWithActiveKey(encryptedText: string): boolean {
  const parts = encryptedText.split(':')
  return parts.length === 5 && parts[0] === VERSION_PREFIX && parts[1] === activeEncryptionKeyId()
}

/** True only for an authenticated unversioned GCM ciphertext under the active key. */
export function isUnversionedGcmWithActiveKey(encryptedText: string): boolean {
  if (encryptedText.split(':').length !== 3) return false
  try {
    decryptWithActiveKey(encryptedText)
    return true
  } catch {
    return false
  }
}

/**
 * Convert any configured-key ciphertext to the active versioned format.
 * The returned plaintext stays in process memory only; callers must never log it.
 */
export function reencryptCiphertext(encryptedText: string): { ciphertext: string; changed: boolean } {
  if (isEncryptedWithActiveKey(encryptedText)) {
    // Verify current records still decrypt successfully before treating them as done.
    decryptWithActiveKey(encryptedText)
    return { ciphertext: encryptedText, changed: false }
  }
  const plaintext = decrypt(encryptedText)
  const ciphertext = encrypt(plaintext)
  if (decryptWithActiveKey(ciphertext) !== plaintext) {
    throw new Error('Re-encryption verification failed')
  }
  return { ciphertext, changed: true }
}

/** Cheap structural detector for the historical CBC format. */
export function isLegacyFormat(encryptedText: string): boolean {
  return encryptedText.split(':').length === 2
}
