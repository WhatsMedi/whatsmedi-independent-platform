import { createClient } from '@supabase/supabase-js'
import {
  activeEncryptionKeyId,
  decrypt,
  decryptWithActiveKey,
  encryptUnversionedWithActiveKey,
  isEncryptedWithActiveKey,
  isUnversionedGcmWithActiveKey,
  reencryptCiphertext,
} from '../src/lib/whatsapp/encryption.ts'

const PAGE_SIZE = 250
const TARGETS = [
  { table: 'whatsapp_config', id: 'id', fields: ['access_token', 'verify_token'] },
  { table: 'ai_configs', id: 'id', fields: ['api_key', 'embeddings_api_key'] },
  { table: 'webhook_endpoints', id: 'id', fields: ['secret'] },
]
let stage = 'initialization'

async function scan(client) {
  const snapshot = []
  for (const target of TARGETS) {
    const columns = [target.id, ...target.fields].join(',')
    let afterId
    for (;;) {
      let query = client.from(target.table).select(columns).order(target.id).limit(PAGE_SIZE)
      if (afterId) query = query.gt(target.id, afterId)
      const { data, error } = await query
      if (error) throw new Error('database_scan_failed')
      if (!data?.length) break
      for (const row of data) {
        const id = row[target.id]
        if (typeof id !== 'string') throw new Error('database_record_id_invalid')
        for (const field of target.fields) {
          const ciphertext = row[field]
          if (ciphertext == null) continue
          if (typeof ciphertext !== 'string' || !ciphertext) throw new Error('ciphertext_shape_invalid')
          snapshot.push({ table: target.table, id, field, ciphertext })
        }
      }
      afterId = data[data.length - 1][target.id]
      if (data.length < PAGE_SIZE) break
    }
  }
  return snapshot
}

async function main() {
  stage = 'configuration_validation'
  const auditCurrent = process.argv.includes('--audit-current')
  const apply = process.argv.includes('--apply')
  if (!auditCurrent && !process.env.ENCRYPTION_KEY_PREVIOUS) throw new Error('previous_key_missing')
  if (activeEncryptionKeyId() === '') throw new Error('active_key_invalid')
  if (!auditCurrent && process.env.ENCRYPTION_KEY?.toLowerCase() === process.env.ENCRYPTION_KEY_PREVIOUS.toLowerCase()) {
    throw new Error('rotation_keys_match')
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) throw new Error('supabase_admin_config_missing')

  const rollbackLegacy = process.argv.includes('--rollback-legacy-format')
  const isCurrent = rollbackLegacy ? isUnversionedGcmWithActiveKey : isEncryptedWithActiveKey
  const makeReplacement = (ciphertext) => {
    if (!rollbackLegacy) return reencryptCiphertext(ciphertext)
    const plaintext = decrypt(ciphertext)
    const replacement = encryptUnversionedWithActiveKey(plaintext)
    if (decryptWithActiveKey(replacement) !== plaintext) throw new Error('rollback_verification_failed')
    return { ciphertext: replacement, changed: true }
  }
  const client = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { 'x-gate7-operation': 'encryption-rekey' } },
  })
  stage = 'database_scan'
  const snapshot = await scan(client)

  if (auditCurrent) {
    stage = 'active_key_decrypt_audit'
    const formats = { versionedGcm: 0, unversionedGcm: 0, legacyCbc: 0, malformed: 0 }
    const failuresByField = {}
    let decryptedFields = 0
    for (const record of snapshot) {
      const parts = record.ciphertext.split(':')
      if (parts.length === 5 && parts[0] === 'v2') formats.versionedGcm += 1
      else if (parts.length === 3) formats.unversionedGcm += 1
      else if (parts.length === 2) formats.legacyCbc += 1
      else formats.malformed += 1
      try {
        decryptWithActiveKey(record.ciphertext)
        decryptedFields += 1
      } catch (error) {
        const message = error instanceof Error ? error.message : ''
        const category = /key version/.test(message)
          ? 'key_version_unavailable'
          : /unrecognised format|IV length|auth-tag length/.test(message)
            ? 'malformed_ciphertext'
            : 'active_key_decrypt_failed'
        const field = `${record.table}.${record.field}`
        failuresByField[field] = (failuresByField[field] ?? 0) + 1
        failuresByField[`category:${category}`] = (failuresByField[`category:${category}`] ?? 0) + 1
      }
    }
    console.log(JSON.stringify({
      operation: 'gate7_encryption_current_key_audit',
      status: decryptedFields === snapshot.length ? 'verified' : 'blocked',
      tables: TARGETS.map(({ table, fields }) => ({ table, fields })),
      targetedFields: snapshot.length,
      decryptedFields,
      formats,
      failuresByField,
      valuesLogged: false,
      plaintextLogged: false,
      ciphertextLogged: false,
      keyMaterialLogged: false,
    }))
    if (decryptedFields !== snapshot.length) process.exitCode = 2
    return
  }

  // Complete a read-only decrypt preflight before any row is modified.
  stage = 'decrypt_preflight'
  for (const record of snapshot) {
    const plaintext = decrypt(record.ciphertext)
    if (isCurrent(record.ciphertext)) {
      if (decryptWithActiveKey(record.ciphertext) !== plaintext) throw new Error('active_ciphertext_verification_failed')
    } else {
      const replacement = makeReplacement(record.ciphertext)
      if (!replacement.changed || decryptWithActiveKey(replacement.ciphertext) !== plaintext) {
        throw new Error('candidate_ciphertext_verification_failed')
      }
    }
  }

  const counts = {
    targetedFields: snapshot.length,
    alreadyCurrent: snapshot.filter((item) => isCurrent(item.ciphertext)).length,
    pending: snapshot.filter((item) => !isCurrent(item.ciphertext)).length,
    migrated: 0,
    compareAndSetConflicts: 0,
  }

  if (apply) {
    stage = 'compare_and_set_updates'
    for (const record of snapshot) {
      if (isCurrent(record.ciphertext)) continue
      const plaintext = decrypt(record.ciphertext)
      const replacement = makeReplacement(record.ciphertext)
      if (decryptWithActiveKey(replacement.ciphertext) !== plaintext) throw new Error('plaintext_equivalence_failed')
      const { data, error } = await client
        .from(record.table)
        .update({ [record.field]: replacement.ciphertext })
        .eq('id', record.id)
        .eq(record.field, record.ciphertext)
        .select('id')
      if (error) throw new Error('database_update_failed')
      if (!data?.length) {
        counts.compareAndSetConflicts += 1
        throw new Error('compare_and_set_conflict')
      }
      counts.migrated += 1
    }

    // Fresh read-back verifies that only the active key is now needed.
    stage = 'active_key_readback'
    const verified = await scan(client)
    for (const record of verified) {
      if (!isCurrent(record.ciphertext)) throw new Error('old_key_ciphertext_remaining')
      decryptWithActiveKey(record.ciphertext)
    }
    if (verified.length !== counts.targetedFields) throw new Error('dataset_changed_during_rotation')
    counts.targetedFields = verified.length
    counts.alreadyCurrent = verified.length
    counts.pending = 0
  }

  console.log(JSON.stringify({
    operation: 'gate7_encryption_rotation',
    mode: apply ? 'apply' : 'dry_run',
    rollbackLegacyFormat: rollbackLegacy,
    status: apply ? 'verified' : 'preflight_passed',
    activeKeyId: activeEncryptionKeyId(),
    tables: TARGETS.map(({ table, fields }) => ({ table, fields })),
    counts,
    plaintextLogged: false,
    ciphertextLogged: false,
    keyMaterialLogged: false,
  }))
}

main().catch(() => {
  // Do not expose provider, database, or cryptographic errors in output.
  console.error(JSON.stringify({ operation: 'gate7_encryption', status: 'failed', failedStage: stage }))
  process.exitCode = 1
})
