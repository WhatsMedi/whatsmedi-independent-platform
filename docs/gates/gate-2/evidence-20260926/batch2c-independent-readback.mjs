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
if (!handoffPath) throw new Error('handoff path required')
const expected = JSON.parse(readFileSync(handoffPath, 'utf8'))

async function rest(token, path) {
  const response = await fetch(`${url}/rest/v1/${path}`, {
    headers: {
      apikey: token,
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      Prefer: 'count=exact',
    },
  })
  const text = await response.text()
  let body
  try {
    body = text ? JSON.parse(text) : []
  } catch {
    body = { parseError: true, length: text.length }
  }
  return { status: response.status, body }
}

const account = `account_id=eq.${expected.accountId}`
const provider = await rest(
  key,
  `whatsmedi_providers?${account}&select=id,account_id,person_id,user_id,verified_phone,mobile_verified_at,professional_verification,active`
)
const organisation = await rest(
  key,
  `whatsmedi_organisations?${account}&select=id,account_id,name,provider_type`
)
const clinic = await rest(
  key,
  `whatsmedi_clinics?${account}&select=id,account_id,organisation_id,name`
)
const membership = await rest(
  key,
  `whatsmedi_provider_clinics?${account}&select=provider_id,clinic_id,role`
)
const digital = await rest(
  key,
  `whatsmedi_digital_clinics?${account}&select=id,account_id,clinic_id,crm_status,caredesk_status,activated_at`
)
const trial = await rest(
  key,
  `whatsmedi_trial_entitlements?${account}&select=id,account_id,product,starts_at,ends_at,status`
)
const command = await rest(
  key,
  `whatsmedi_operational_commands?${account}&command_key=eq.${expected.commandKey}&select=command_key,actor_id,operation,payload`
)
const anonProvider = await rest(
  anon,
  `whatsmedi_providers?id=eq.${expected.providerId}&select=id`
)

const providerRow = Array.isArray(provider.body) ? provider.body[0] : null
const organisationRow = Array.isArray(organisation.body) ? organisation.body[0] : null
const clinicRow = Array.isArray(clinic.body) ? clinic.body[0] : null
const membershipRow = Array.isArray(membership.body) ? membership.body[0] : null
const digitalRow = Array.isArray(digital.body) ? digital.body[0] : null
const trialRow = Array.isArray(trial.body) ? trial.body[0] : null
const commandRow = Array.isArray(command.body) ? command.body[0] : null
const trialDays = trialRow
  ? Math.round(
      (new Date(trialRow.ends_at).getTime() -
        new Date(trialRow.starts_at).getTime()) /
        86400000
    )
  : null

const attribution = {
  oneProvider: Array.isArray(provider.body) && provider.body.length === 1,
  providerIdentity: providerRow?.id === expected.providerId && providerRow?.user_id === expected.actorId && providerRow?.person_id === expected.personId,
  mobileVerified: Boolean(providerRow?.verified_phone && providerRow?.mobile_verified_at),
  professionalVerification: providerRow?.professional_verification === 'not_verified',
  oneOrganisation: Array.isArray(organisation.body) && organisation.body.length === 1,
  organisationType: organisationRow?.provider_type === expected.providerType,
  oneClinic: Array.isArray(clinic.body) && clinic.body.length === 1 && clinicRow?.id === expected.clinicId && clinicRow?.organisation_id === organisationRow?.id,
  oneMembership: Array.isArray(membership.body) && membership.body.length === 1 && membershipRow?.role === 'owner' && membershipRow?.provider_id === expected.providerId && membershipRow?.clinic_id === expected.clinicId,
  oneDigitalClinic: Array.isArray(digital.body) && digital.body.length === 1 && digitalRow?.clinic_id === expected.clinicId && digitalRow?.crm_status === 'active' && digitalRow?.caredesk_status === 'active' && Boolean(digitalRow?.activated_at),
  oneTrial: Array.isArray(trial.body) && trial.body.length === 1 && trialRow?.product === 'digital_clinic' && trialRow?.status === 'active' && trialDays === 15,
  channel: commandRow?.payload?.channel === expected.channel && commandRow?.actor_id === expected.actorId && commandRow?.operation === 'provision',
  anonDenied: anonProvider.status === 401,
}

const pass = Object.values(attribution).every(Boolean)
const evidence = {
  checkedAt: new Date().toISOString(),
  runtime: 'separate-node-process-postgrest',
  host,
  schemaModified: false,
  pass,
  attribution,
  trialDays,
  digitalClinicId: digitalRow?.id ?? null,
  trial: trialRow
    ? { id: trialRow.id, starts_at: trialRow.starts_at, ends_at: trialRow.ends_at, status: trialRow.status }
    : null,
}
writeFileSync(
  new URL('./batch2c-independent-readback.json', import.meta.url),
  JSON.stringify(evidence, null, 2)
)
console.log(JSON.stringify({ host, pass, trialDays, anonStatus: anonProvider.status }))
if (!pass) process.exitCode = 1
