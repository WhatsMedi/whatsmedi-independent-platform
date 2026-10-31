import { readFileSync, writeFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'

const env = Object.fromEntries(
  readFileSync(new URL('../../../../.env.local', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => {
      const index = line.indexOf('=')
      let value = line.slice(index + 1).trim()
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) value = value.slice(1, -1)
      return [line.slice(0, index).trim(), value]
    })
)
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})

async function cleanup(userId) {
  const profile = await db.from('profiles').select('account_id').eq('user_id', userId).maybeSingle()
  const steps = []
  if (profile.data?.account_id) {
    const profileDelete = await db.from('profiles').delete().eq('user_id', userId)
    steps.push({ step: 'profile', error: profileDelete.error?.message ?? null })
    const accountDelete = await db.from('accounts').delete().eq('id', profile.data.account_id).eq('owner_user_id', userId)
    steps.push({ step: 'account', error: accountDelete.error?.message ?? null })
  } else {
    steps.push({ step: 'profile-lookup', error: profile.error?.message ?? 'no profile' })
  }
  const removed = await db.auth.admin.deleteUser(userId)
  steps.push({ step: 'user', error: removed.error ? { message: removed.error.message, status: removed.error.status } : null })
  return steps
}

const email = 'gate2-b2b-synth-20260926b-owner@example.invalid'
const created = await db.auth.admin.createUser({
  email,
  password: randomUUID(),
  email_confirm: true,
  phone: '910261209021',
  phone_confirm: true,
  user_metadata: { full_name: `SYNTHETIC ${email}` },
})
const result = {
  checkedAt: new Date().toISOString(),
  created: Boolean(created.data.user),
  userId: created.data.user?.id ?? null,
  error: created.error
    ? { name: created.error.name, message: created.error.message, status: created.error.status, code: created.error.code }
    : null,
  cleanup: null,
}
if (created.data.user) result.cleanup = await cleanup(created.data.user.id)
const probeUser = 'f5bcf9a5-259f-4529-9d4b-cc59c428e189'
result.probeCleanup = await cleanup(probeUser)
writeFileSync(new URL('./batch2b-create-exact-probe.json', import.meta.url), JSON.stringify(result, null, 2))
console.log(JSON.stringify({ created: result.created, error: result.error, cleanup: result.cleanup, probeCleanup: result.probeCleanup }))
