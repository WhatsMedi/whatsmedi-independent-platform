import crypto from 'node:crypto'

const MAX_AGE_SECONDS = 10 * 60

function markerKey(): Buffer {
  const value = process.env.ENCRYPTION_KEY
  if (!value || !/^[a-f0-9]{64}$/i.test(value)) throw new Error('recovery_marker_key_unavailable')
  return Buffer.from(value, 'hex')
}

function signature(payload: string): Buffer {
  return crypto.createHmac('sha256', markerKey()).update(payload).digest()
}

export function createPasswordRecoveryMarker(now = Date.now()): string {
  const payload = `${Math.floor(now / 1000)}.${crypto.randomBytes(16).toString('hex')}`
  return `${payload}.${signature(payload).toString('hex')}`
}

export function isValidPasswordRecoveryMarker(value: string | undefined, now = Date.now()): boolean {
  if (!value) return false
  const [timestamp, nonce, providedHex, extra] = value.split('.')
  if (!timestamp || !nonce || !providedHex || extra || !/^\d+$/.test(timestamp) || !/^[a-f0-9]{32}$/i.test(nonce) || !/^[a-f0-9]{64}$/i.test(providedHex)) return false
  const issuedAt = Number(timestamp)
  const nowSeconds = Math.floor(now / 1000)
  if (issuedAt > nowSeconds || nowSeconds - issuedAt > MAX_AGE_SECONDS) return false
  try {
    const provided = Buffer.from(providedHex, 'hex')
    const expected = signature(`${timestamp}.${nonce}`)
    return provided.length === expected.length && crypto.timingSafeEqual(provided, expected)
  } catch {
    return false
  }
}
