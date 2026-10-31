import crypto from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  activeEncryptionKeyId,
  decrypt,
  decryptWithActiveKey,
  encrypt,
  encryptUnversionedWithActiveKey,
  isEncryptedWithActiveKey,
  isLegacyFormat,
  isUnversionedGcmWithActiveKey,
  reencryptCiphertext,
} from './encryption'

const OLD_KEY = '11'.repeat(32)
const NEW_KEY = '22'.repeat(32)
const OTHER_KEY = '33'.repeat(32)
const originalActive = process.env.ENCRYPTION_KEY
const originalPrevious = process.env.ENCRYPTION_KEY_PREVIOUS

function oldGcm(plaintext: string, keyHex: string): string {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv)
  let ciphertext = cipher.update(plaintext, 'utf8', 'hex')
  ciphertext += cipher.final('hex')
  return `${iv.toString('hex')}:${ciphertext}:${cipher.getAuthTag().toString('hex')}`
}

function oldCbc(plaintext: string, keyHex: string): string {
  const iv = crypto.randomBytes(16)
  const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(keyHex, 'hex'), iv)
  let ciphertext = cipher.update(plaintext, 'utf8', 'hex')
  ciphertext += cipher.final('hex')
  return `${iv.toString('hex')}:${ciphertext}`
}

describe('versioned encryption and key rotation', () => {
  beforeEach(() => {
    process.env.ENCRYPTION_KEY = OLD_KEY
    delete process.env.ENCRYPTION_KEY_PREVIOUS
  })

  afterEach(() => {
    if (originalActive === undefined) delete process.env.ENCRYPTION_KEY
    else process.env.ENCRYPTION_KEY = originalActive
    if (originalPrevious === undefined) delete process.env.ENCRYPTION_KEY_PREVIOUS
    else process.env.ENCRYPTION_KEY_PREVIOUS = originalPrevious
  })

  it('writes a versioned active-key envelope and decrypts it', () => {
    const ciphertext = encrypt('synthetic-token')
    expect(ciphertext.split(':')).toHaveLength(5)
    expect(ciphertext.startsWith(`v2:${activeEncryptionKeyId()}:`)).toBe(true)
    expect(decrypt(ciphertext)).toBe('synthetic-token')
    expect(isEncryptedWithActiveKey(ciphertext)).toBe(true)
  })

  it('roundtrips empty and multibyte plaintext with independent IVs', () => {
    expect(decrypt(encrypt(''))).toBe('')
    const first = encrypt('synthetic-✓-🔐')
    const second = encrypt('synthetic-✓-🔐')
    expect(first).not.toBe(second)
    expect(decrypt(first)).toBe('synthetic-✓-🔐')
    expect(decrypt(second)).toBe('synthetic-✓-🔐')
  })

  it('decrypts previous-key versioned and pre-versioned GCM data during rotation', () => {
    const versionedOld = encrypt('old-versioned')
    process.env.ENCRYPTION_KEY = NEW_KEY
    process.env.ENCRYPTION_KEY_PREVIOUS = OLD_KEY
    expect(decrypt(versionedOld)).toBe('old-versioned')
    expect(decrypt(oldGcm('old-unversioned', OLD_KEY))).toBe('old-unversioned')
    expect(() => decryptWithActiveKey(versionedOld)).toThrow(/active key/)
  })

  it('decrypts mixed-key records and re-encrypts idempotently with the new key', () => {
    const oldVersioned = encrypt('legacy-b')
    process.env.ENCRYPTION_KEY = NEW_KEY
    process.env.ENCRYPTION_KEY_PREVIOUS = OLD_KEY
    const mixed = [oldGcm('legacy-a', OLD_KEY), oldVersioned, encrypt('already-current')]
    const rotated = mixed.map((value) => reencryptCiphertext(value))
    expect(rotated.map(({ changed }) => changed)).toEqual([true, true, false])
    expect(rotated.map(({ ciphertext }) => decryptWithActiveKey(ciphertext))).toEqual([
      'legacy-a', 'legacy-b', 'already-current',
    ])
    expect(rotated.map(({ ciphertext }) => reencryptCiphertext(ciphertext).changed)).toEqual([
      false, false, false,
    ])
  })

  it('supports interruption and resume without changing already migrated values', () => {
    process.env.ENCRYPTION_KEY = NEW_KEY
    process.env.ENCRYPTION_KEY_PREVIOUS = OLD_KEY
    const source = [oldGcm('row-a', OLD_KEY), oldGcm('row-b', OLD_KEY)]
    const afterFirstBatch = [reencryptCiphertext(source[0]).ciphertext, source[1]]
    const afterResume = afterFirstBatch.map((value) => reencryptCiphertext(value).ciphertext)
    expect(afterResume[0]).toBe(afterFirstBatch[0])
    expect(afterResume.map(decryptWithActiveKey)).toEqual(['row-a', 'row-b'])
  })

  it('supports key-order rollback while retaining decryptability', () => {
    process.env.ENCRYPTION_KEY = NEW_KEY
    process.env.ENCRYPTION_KEY_PREVIOUS = OLD_KEY
    const migrated = reencryptCiphertext(oldGcm('rollback-safe', OLD_KEY)).ciphertext
    process.env.ENCRYPTION_KEY = OLD_KEY
    process.env.ENCRYPTION_KEY_PREVIOUS = NEW_KEY
    expect(decrypt(migrated)).toBe('rollback-safe')
    const legacyFormat = encryptUnversionedWithActiveKey(decrypt(migrated))
    expect(decryptWithActiveKey(legacyFormat)).toBe('rollback-safe')
    expect(isUnversionedGcmWithActiveKey(legacyFormat)).toBe(true)
    expect(legacyFormat.split(':')).toHaveLength(3)
  })

  it('keeps source ciphertext untouched when decryption or verification fails', () => {
    process.env.ENCRYPTION_KEY = NEW_KEY
    process.env.ENCRYPTION_KEY_PREVIOUS = OLD_KEY
    const source = oldGcm('synthetic', OTHER_KEY)
    const original = source
    expect(() => reencryptCiphertext(source)).toThrow(/authenticated/)
    expect(source).toBe(original)
  })

  it('rejects invalid and duplicate configured keys without disclosing them', () => {
    process.env.ENCRYPTION_KEY = 'bad-secret-value'
    expect(() => encrypt('x')).toThrow('ENCRYPTION_KEY must be 64 hexadecimal characters')
    process.env.ENCRYPTION_KEY = OLD_KEY
    process.env.ENCRYPTION_KEY_PREVIOUS = OLD_KEY
    expect(() => encrypt('x')).toThrow('ENCRYPTION_KEY_PREVIOUS must differ from ENCRYPTION_KEY')
  })

  it('authenticates GCM data and retains legacy CBC compatibility', () => {
    const encrypted = encrypt('authenticated')
    const [, , iv, body, tag] = encrypted.split(':')
    const tamperedBody = `${(parseInt(body.slice(0, 2), 16) ^ 255).toString(16).padStart(2, '0')}${body.slice(2)}`
    expect(() => decrypt(`v2:${activeEncryptionKeyId()}:${iv}:${tamperedBody}:${tag}`)).toThrow()
    expect(decrypt(oldCbc('legacy-cbc', OLD_KEY))).toBe('legacy-cbc')
    expect(isLegacyFormat(oldCbc('legacy-cbc', OLD_KEY))).toBe(true)
    expect(isLegacyFormat(encrypted)).toBe(false)
  })
})
