import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const PAGE_SIZE = 250
const TARGETS = [
  { table: 'whatsapp_config', id: 'id', fields: ['access_token', 'verify_token'] },
  { table: 'ai_configs', id: 'id', fields: ['api_key', 'embeddings_api_key'] },
  { table: 'webhook_endpoints', id: 'id', fields: ['secret'] },
]
const outputPath = path.resolve(
  process.cwd(),
  'docs/gates/gate-7/evidence-20261005-final-blockers/encryption-rotation-readonly-preflight-post-replacement.json',
)

function structurallyValid(value) {
  const hex = (part, exactLength) =>
    typeof part === 'string' && /^[a-f0-9]*$/i.test(part) && part.length % 2 === 0 &&
    (exactLength === undefined || part.length === exactLength)
  const parts = value.split(':')
  if (parts.length === 5 && parts[0] === 'v2') {
    return /^[a-f0-9]{16}$/i.test(parts[1]) && hex(parts[2], 24) && hex(parts[3]) && hex(parts[4], 32)
  }
  if (parts.length === 3) return hex(parts[0], 24) && hex(parts[1]) && hex(parts[2], 32)
  if (parts.length === 2) return hex(parts[0], 32) && hex(parts[1]) && parts[1].length >= 32 && parts[1].length % 32 === 0
  return false
}

async function main() {
  const currentKey = process.env.ENCRYPTION_KEY
  const previousKey = process.env.ENCRYPTION_KEY_PREVIOUS
  if (!/^[a-f0-9]{64}$/i.test(currentKey ?? '') || !/^[a-f0-9]{64}$/i.test(previousKey ?? '')) {
    throw new Error('key_configuration_invalid')
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) throw new Error('database_configuration_invalid')

  const { decryptWithActiveKey } = await import(pathToFileURL(
    path.resolve(process.cwd(), 'src/lib/whatsapp/encryption.ts'),
  ).href)
  const client = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { 'x-gate7-operation': 'encryption-key-readonly-classification' } },
  })
  const originalCurrent = process.env.ENCRYPTION_KEY
  const originalPrevious = process.env.ENCRYPTION_KEY_PREVIOUS
  const counts = {
    recordsScanned: 0,
    encryptedFieldsScanned: 0,
    decryptableWithCurrent: 0,
    decryptableWithPrevious: 0,
    decryptableWithNeither: 0,
    invalid: 0,
    decryptableWithBoth: 0,
    writesPerformed: 0,
  }

  function decryptsWith(ciphertext, key) {
    process.env.ENCRYPTION_KEY = key
    delete process.env.ENCRYPTION_KEY_PREVIOUS
    try {
      decryptWithActiveKey(ciphertext)
      return true
    } catch {
      return false
    } finally {
      process.env.ENCRYPTION_KEY = originalCurrent
      if (originalPrevious === undefined) delete process.env.ENCRYPTION_KEY_PREVIOUS
      else process.env.ENCRYPTION_KEY_PREVIOUS = originalPrevious
    }
  }

  for (const target of TARGETS) {
    let afterId
    for (;;) {
      let query = client.from(target.table).select([target.id, ...target.fields].join(',')).order(target.id).limit(PAGE_SIZE)
      if (afterId) query = query.gt(target.id, afterId)
      const { data, error } = await query
      if (error || !Array.isArray(data)) throw new Error('database_read_failed')
      counts.recordsScanned += data.length
      for (const row of data) {
        for (const field of target.fields) {
          const ciphertext = row[field]
          if (ciphertext == null) continue
          counts.encryptedFieldsScanned += 1
          if (typeof ciphertext !== 'string' || !structurallyValid(ciphertext)) {
            counts.invalid += 1
            continue
          }
          const current = decryptsWith(ciphertext, currentKey)
          const previous = decryptsWith(ciphertext, previousKey)
          if (current) counts.decryptableWithCurrent += 1
          if (previous) counts.decryptableWithPrevious += 1
          if (current && previous) counts.decryptableWithBoth += 1
          if (!current && !previous) counts.decryptableWithNeither += 1
        }
      }
      if (data.length < PAGE_SIZE) break
      afterId = data[data.length - 1]?.[target.id]
      if (typeof afterId !== 'string') throw new Error('database_cursor_invalid')
    }
  }

  const report = {
    gate: 7,
    operation: 'read-only production encryption-key classification preflight',
    status: counts.decryptableWithNeither === 0 && counts.invalid === 0 ? 'PASS' : 'FAIL',
    target: { project: 'nurturing-vibrancy', environment: 'production', service: 'wacrm' },
    counts,
    keysLogged: false,
    plaintextLogged: false,
    ciphertextLogged: false,
    databaseMutations: false,
  }
  fs.writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`, { flag: 'w' })
  process.stdout.write(`${JSON.stringify(report)}\n`)
}

main().catch(() => {
  process.stderr.write('{"gate":7,"operation":"read-only production encryption-key classification preflight","status":"FAIL","countsAvailable":false,"databaseMutations":false,"secretsLogged":false}\n')
  process.exitCode = 1
})
