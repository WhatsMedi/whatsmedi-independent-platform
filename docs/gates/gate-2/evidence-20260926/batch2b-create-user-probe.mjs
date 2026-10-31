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
const email = `gate2-b2b-probe-${randomUUID()}@example.invalid`
const created = await db.auth.admin.createUser({
  email,
  password: randomUUID(),
  email_confirm: true,
  user_metadata: { full_name: 'SYNTHETIC probe' },
})
const result = {
  checkedAt: new Date().toISOString(),
  host: new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname,
  created: Boolean(created.data.user),
  userId: created.data.user?.id ?? null,
  error: created.error
    ? { message: created.error.message, status: created.error.status, code: created.error.code }
    : null,
  deleted: null,
}
if (created.data.user) {
  const removed = await db.auth.admin.deleteUser(created.data.user.id)
  result.deleted = removed.error ? { message: removed.error.message, status: removed.error.status } : { ok: true }
}
writeFileSync(new URL('./batch2b-create-user-probe.json', import.meta.url), JSON.stringify(result, null, 2))
console.log(JSON.stringify({ created: result.created, error: result.error, deleted: result.deleted }))
