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
      ) {
        value = value.slice(1, -1)
      }
      return [line.slice(0, index).trim(), value]
    })
)

const url = env.NEXT_PUBLIC_SUPABASE_URL
const key = env.SUPABASE_SERVICE_ROLE_KEY
const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY
if (!url || !key || !anon) throw new Error('missing supabase env')
const host = new URL(url).hostname
if (host !== 'tyaittqixrzufrqbppqb.supabase.co') {
  throw new Error('unexpected supabase host')
}

const handoffPath = process.argv[2]
const expected = handoffPath
  ? JSON.parse(readFileSync(handoffPath, 'utf8'))
  : {
      id: '0cd9a548-ccc9-419b-8440-2a60ca914b25',
      journeyId: 'ef3a5ce9-2279-472c-85ea-47f763dcd349',
      accountId: 'bbd16772-e5cb-4293-8467-82f549507a9f',
      personId: '0852a9b2-cd65-4784-841b-b1a90f142e84',
      actorId: 'a08627fe-4558-407a-bce4-f7acb7321ffb',
    }

async function rest(token, path) {
  const response = await fetch(`${url}/rest/v1/${path}`, {
    headers: {
      apikey: token,
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  })
  const text = await response.text()
  let body
  try {
    body = JSON.parse(text)
  } catch {
    body = { parseError: true, length: text.length }
  }
  return { status: response.status, body }
}

const select =
  'id,account_id,person_id,contact_id,journey_id,appointment_id,follow_up_id,outcome_type,result,status,occurred_at,created_at,metadata'
const byId = await rest(
  key,
  `whatsmedi_outcomes?id=eq.${expected.id}&select=${select}`
)
const byJourney = await rest(
  key,
  `whatsmedi_outcomes?journey_id=eq.${expected.journeyId}&select=id,account_id,person_id,status`
)
const journeyRow = await rest(
  key,
  `whatsmedi_journeys?id=eq.${expected.journeyId}&select=id,state,account_id,owner_user_id`
)
const anonRead = await rest(anon, `whatsmedi_outcomes?id=eq.${expected.id}&select=id`)
const row = Array.isArray(byId.body) ? byId.body[0] : null
const actorId = row?.metadata?.actorId ?? null
const attribution = {
  rowPresent: Boolean(row),
  person: row?.person_id === expected.personId,
  journey: row?.journey_id === expected.journeyId,
  account: row?.account_id === expected.accountId,
  actor: actorId === expected.actorId,
  status: row?.status === 'recorded',
  timestamps: Boolean(row?.occurred_at && row?.created_at),
  journeyState: Array.isArray(journeyRow.body)
    ? journeyRow.body[0]?.state ?? null
    : null,
  journeyAccount: Array.isArray(journeyRow.body)
    ? journeyRow.body[0]?.account_id === expected.accountId
    : false,
  anonDenied: anonRead.status === 401 || (Array.isArray(anonRead.body) && anonRead.body.length === 0),
}
const pass =
  attribution.rowPresent &&
  attribution.person &&
  attribution.journey &&
  attribution.account &&
  attribution.actor &&
  attribution.status &&
  attribution.timestamps &&
  attribution.journeyState === 'OUTCOME_RECORDED' &&
  attribution.journeyAccount &&
  attribution.anonDenied

const evidence = {
  checkedAt: new Date().toISOString(),
  runtime: 'separate-node-process-postgrest',
  host,
  schemaModified: false,
  handoff: handoffPath ?? null,
  pass,
  attribution,
  expected,
  serviceRoleById: {
    status: byId.status,
    count: Array.isArray(byId.body) ? byId.body.length : null,
    rows: byId.body,
  },
  serviceRoleByJourney: {
    status: byJourney.status,
    count: Array.isArray(byJourney.body) ? byJourney.body.length : null,
    rows: byJourney.body,
  },
  journey: { status: journeyRow.status, rows: journeyRow.body },
  anonById: {
    status: anonRead.status,
    count: Array.isArray(anonRead.body) ? anonRead.body.length : null,
    body: anonRead.body,
  },
}

writeFileSync(
  new URL('./batch2b-independent-readback.json', import.meta.url),
  JSON.stringify(evidence, null, 2)
)
console.log(
  JSON.stringify({
    host,
    pass,
    byIdStatus: byId.status,
    byIdCount: evidence.serviceRoleById.count,
    journeyState: attribution.journeyState,
    anonStatus: anonRead.status,
  })
)
if (handoffPath && !pass) process.exitCode = 1
