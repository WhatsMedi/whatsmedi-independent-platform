import { readFileSync, writeFileSync } from 'node:fs'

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
const url = env.NEXT_PUBLIC_SUPABASE_URL
const key = env.SUPABASE_SERVICE_ROLE_KEY
const headers = { apikey: key, Authorization: `Bearer ${key}` }
const found = []
let scanned = 0
let pages = 0
let lastStatus = 0
for (let page = 1; page <= 30; page += 1) {
  const response = await fetch(`${url}/auth/v1/admin/users?page=${page}&per_page=200`, { headers })
  lastStatus = response.status
  const body = await response.json()
  const users = body.users ?? []
  pages += 1
  scanned += users.length
  for (const user of users) {
    const email = user.email ?? ''
    const phone = user.phone ?? ''
    if (email.includes('gate2-b2') || phone.startsWith('9102612090')) {
      found.push({ id: user.id, email, phone, created_at: user.created_at })
    }
  }
  if (users.length < 200) break
}
const knownIds = [
  'a08627fe-4558-407a-bce4-f7acb7321ffb',
  'bbd16772-e5cb-4293-8467-82f549507a9f',
]
const known = []
for (const id of knownIds) {
  const response = await fetch(`${url}/auth/v1/admin/users/${id}`, { headers })
  const body = await response.json()
  known.push({
    id,
    status: response.status,
    email: body.email ?? body.user?.email ?? null,
    phone: body.phone ?? body.user?.phone ?? null,
    code: body.code ?? body.error_code ?? null,
    message: body.message ?? body.msg ?? null,
  })
}
writeFileSync(
  new URL('./batch2b-leftover-users.json', import.meta.url),
  JSON.stringify({ checkedAt: new Date().toISOString(), scanned, pages, lastStatus, count: found.length, users: found, known }, null, 2)
)
const visible = []
{
  const response = await fetch(`${url}/auth/v1/admin/users?page=1&per_page=200`, { headers })
  const body = await response.json()
  for (const user of body.users ?? []) {
    const email = user.email ?? ''
    visible.push({
      id: user.id,
      emailIncludesPrefix: email.includes('gate2-b2b-synth'),
      emailIncludesExampleInvalid: email.includes('example.invalid'),
      emailLength: email.length,
      phonePresent: Boolean(user.phone),
      created_at: user.created_at,
    })
  }
}
console.log(JSON.stringify({ scanned, pages, lastStatus, count: found.length, known, visible }))
