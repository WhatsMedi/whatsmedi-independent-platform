import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const PAGE_SIZE = 250
const TABLES = [
  { table: 'whatsapp_config', fields: ['access_token', 'verify_token'] },
  { table: 'ai_configs', fields: ['api_key', 'embeddings_api_key'] },
  { table: 'webhook_endpoints', fields: ['secret'] },
]

function decryptWithoutReturning(ciphertext, key) {
  const parts = ciphertext.split(':')
  let decipher
  if (parts.length === 3) {
    const iv = Buffer.from(parts[0], 'hex')
    const authTag = Buffer.from(parts[2], 'hex')
    if (iv.length !== 12 || authTag.length !== 16) return 'malformed'
    decipher = crypto.createDecipheriv('aes-256-gcm', key, iv)
    decipher.setAuthTag(authTag)
    const body = decipher.update(Buffer.from(parts[1], 'hex'))
    const final = decipher.final()
    body.fill(0)
    final.fill(0)
    return 'decrypted'
  }
  if (parts.length === 2) {
    const iv = Buffer.from(parts[0], 'hex')
    if (iv.length !== 16) return 'malformed'
    decipher = crypto.createDecipheriv('aes-256-cbc', key, iv)
    const body = decipher.update(Buffer.from(parts[1], 'hex'))
    const final = decipher.final()
    body.fill(0)
    final.fill(0)
    return 'decrypted'
  }
  return 'malformed'
}

async function fetchPage(baseUrl, serviceKey, table, fields, afterId) {
  const url = new URL(`/rest/v1/${table}`, baseUrl)
  url.searchParams.set('select', ['id', ...fields].join(','))
  url.searchParams.set('order', 'id.asc')
  url.searchParams.set('limit', String(PAGE_SIZE))
  if (afterId) url.searchParams.set('id', `gt.${afterId}`)
  const response = await fetch(url, {
    headers: {
      apikey: serviceKey,
      authorization: `Bearer ${serviceKey}`,
      accept: 'application/json',
      'cache-control': 'no-store',
    },
  })
  if (!response.ok) throw new Error(`postgrest_status_${response.status}`)
  return response.json()
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const keyHex = process.env.ENCRYPTION_KEY
  if (!url || !serviceKey || !/^[a-f0-9]{64}$/i.test(keyHex ?? '')) throw new Error('production_config_invalid')
  const key = Buffer.from(keyHex, 'hex')
  const compareLocal = process.argv.includes('--compare-local-env')
  const localCandidates = []
  if (compareLocal) {
    const candidates = fs.readdirSync(process.cwd()).filter((name) =>
      /^\.env\.local(?:\.backup-.*|\.example)?$/.test(name) &&
      fs.statSync(path.resolve(process.cwd(), name)).isFile(),
    )
    for (const name of candidates) {
      const localEnv = fs.readFileSync(path.resolve(process.cwd(), name), 'utf8')
      const localLine = localEnv.split(/\r?\n/).find((line) => line.startsWith('ENCRYPTION_KEY='))
      const candidate = localLine?.slice('ENCRYPTION_KEY='.length).trim().replace(/^['"]|['"]$/g, '')
      if (/^[a-f0-9]{64}$/i.test(candidate ?? '')) {
        localCandidates.push({ name, key: Buffer.from(candidate, 'hex'), authenticatedGcmMatches: 0, legacyCbcMatches: 0 })
      }
    }
    if (!localCandidates.length) throw new Error('local_candidates_missing')
  }
  const report = {
    operation: 'gate7_production_encryption_audit',
    status: 'verified',
    rows: {},
    fields: 0,
    decryptedFields: 0,
    formats: { unversionedGcm: 0, legacyCbc: 0, malformed: 0 },
    failuresByField: {},
    localCandidates: compareLocal ? [] : undefined,
    secretValuesLogged: false,
    plaintextLogged: false,
    ciphertextLogged: false,
    encryptionKeyLogged: false,
  }

  for (const { table, fields } of TABLES) {
    let afterId
    let rows = 0
    for (;;) {
      const page = await fetchPage(url, serviceKey, table, fields, afterId)
      if (!Array.isArray(page)) throw new Error('postgrest_shape_invalid')
      if (!page.length) break
      rows += page.length
      for (const row of page) {
        for (const field of fields) {
          const ciphertext = row[field]
          if (ciphertext == null) continue
          report.fields += 1
          const format = ciphertext.split(':').length === 3 ? 'unversionedGcm'
            : ciphertext.split(':').length === 2 ? 'legacyCbc' : 'malformed'
          report.formats[format] += 1
          try {
            const result = decryptWithoutReturning(ciphertext, key)
            if (result !== 'decrypted') throw new Error('malformed')
            report.decryptedFields += 1
          } catch {
            report.status = 'blocked'
            report.failuresByField[`${table}.${field}`] = (report.failuresByField[`${table}.${field}`] ?? 0) + 1
            report.failuresByField['category:active_key_decrypt_failed'] = (report.failuresByField['category:active_key_decrypt_failed'] ?? 0) + 1
          }
          for (const candidate of localCandidates) {
            try {
              if (decryptWithoutReturning(ciphertext, candidate.key) === 'decrypted') {
                if (format === 'unversionedGcm') candidate.authenticatedGcmMatches += 1
                if (format === 'legacyCbc') candidate.legacyCbcMatches += 1
              }
            } catch {
              // Candidate mismatch only; never include ciphertext or key diagnostics.
            }
          }
        }
      }
      afterId = page[page.length - 1]?.id
      if (!afterId || page.length < PAGE_SIZE) break
    }
    report.rows[table] = rows
  }
  if (compareLocal) {
    report.localCandidates = localCandidates.map(({ name, key: candidateKey, authenticatedGcmMatches, legacyCbcMatches }) => ({
      name,
      sameAsRailwayActive: key.equals(candidateKey),
      authenticatedGcmMatches,
      legacyCbcMatches,
    }))
  }
  console.log(JSON.stringify(report))
  if (report.status !== 'verified') process.exitCode = 2
}

main().catch(() => {
  console.error(JSON.stringify({ operation: 'gate7_production_encryption_audit', status: 'failed', detail: 'sanitized_database_or_configuration_error' }))
  process.exitCode = 1
})
