import crypto from 'node:crypto'

const ALGORITHM = 'aes-256-gcm'

function getEncryptionKey(): Buffer {
  const raw = process.env.WHATSMEDI_AI_ENCRYPTION_KEY

  if (!raw) {
    throw new Error(
      'WHATS MEDI AI encryption key is not configured',
    )
  }

  return crypto.createHash('sha256').update(raw).digest()
}

export function encryptAiSecret(secret: string): string {
  if (!secret.trim()) {
    throw new Error('AI secret cannot be empty')
  }

  const iv = crypto.randomBytes(12)
  const key = getEncryptionKey()
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)

  const encrypted = Buffer.concat([
    cipher.update(secret, 'utf8'),
    cipher.final(),
  ])

  const tag = cipher.getAuthTag()

  return [
    iv.toString('base64url'),
    tag.toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.')
}

export function decryptAiSecret(payload: string): string {
  const [ivRaw, tagRaw, encryptedRaw] = payload.split('.')

  if (!ivRaw || !tagRaw || !encryptedRaw) {
    throw new Error('Invalid encrypted AI secret')
  }

  const key = getEncryptionKey()
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    key,
    Buffer.from(ivRaw, 'base64url'),
  )

  decipher.setAuthTag(Buffer.from(tagRaw, 'base64url'))

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedRaw, 'base64url')),
    decipher.final(),
  ])

  return decrypted.toString('utf8')
}
