import { describe, expect, it, beforeEach, afterEach } from 'vitest'
import {
  encryptAiSecret,
  decryptAiSecret,
} from './secrets'

describe('AI secret encryption', () => {
  beforeEach(() => {
    process.env.WHATSMEDI_AI_ENCRYPTION_KEY =
      'local-development-key-change-before-production'
  })

  afterEach(() => {
    delete process.env.WHATSMEDI_AI_ENCRYPTION_KEY
  })

  it('encrypts and decrypts a secret', () => {
    const original = 'test-api-key-123'
    const encrypted = encryptAiSecret(original)

    expect(encrypted).not.toContain(original)
    expect(decryptAiSecret(encrypted)).toBe(original)
  })

  it('produces different ciphertext for repeated encryption', () => {
    const first = encryptAiSecret('same-secret')
    const second = encryptAiSecret('same-secret')

    expect(first).not.toBe(second)
  })

  it('rejects malformed ciphertext', () => {
    expect(() => decryptAiSecret('bad')).toThrow()
  })
})
