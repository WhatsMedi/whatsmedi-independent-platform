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
const handoff = JSON.parse(readFileSync(new URL('./batch2b-outcome-handoff.json', import.meta.url), 'utf8'))
const url = env.NEXT_PUBLIC_SUPABASE_URL
const key = env.SUPABASE_SERVICE_ROLE_KEY
const response = await fetch(
  `${url}/rest/v1/whatsmedi_outcomes?id=eq.${handoff.id}&select=id`,
  { headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/json' } }
)
const body = await response.json()
const evidence = {
  checkedAt: new Date().toISOString(),
  runtime: 'separate-node-process-postgrest-after-cleanup',
  status: response.status,
  count: Array.isArray(body) ? body.length : null,
  outcomeId: handoff.id,
}
writeFileSync(new URL('./batch2b-post-cleanup-read.json', import.meta.url), JSON.stringify(evidence, null, 2))
console.log(JSON.stringify(evidence))
