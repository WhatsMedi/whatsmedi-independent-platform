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
const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const host = new URL(url).hostname
if (host !== 'tyaittqixrzufrqbppqb.supabase.co') throw new Error('unexpected supabase host')
const expected = JSON.parse(readFileSync(process.argv[2], 'utf8'))

async function rest(token, path) {
  const response = await fetch(`${url}/rest/v1/${path}`, {
    headers: { apikey: token, Authorization: `Bearer ${token}`, Accept: 'application/json' },
  })
  const text = await response.text()
  let body
  try { body = text ? JSON.parse(text) : [] } catch { body = { parseError: true } }
  return { status: response.status, body }
}

const account = `account_id=eq.${expected.accountId}`
const journey = await rest(key, `whatsmedi_journeys?id=eq.${expected.journeyId}&select=id,account_id,person_id,service_id,state,owner_user_id`)
const service = await rest(key, `whatsmedi_services?id=eq.${expected.serviceId}&select=id,account_id,provider_id,clinic_id,name`)
const appointment = await rest(key, `whatsmedi_appointments?id=eq.${expected.appointmentId}&select=id,account_id,person_id,provider_id,journey_id,status,metadata`)
const outcome = await rest(key, `whatsmedi_outcomes?id=eq.${expected.outcomeId}&select=id,account_id,person_id,journey_id,appointment_id,follow_up_id,status,metadata`)
const provider = await rest(key, `whatsmedi_providers?id=eq.${expected.providerId}&${account}&select=id,user_id,account_id`)
const digital = await rest(key, `whatsmedi_digital_clinics?${account}&clinic_id=eq.${expected.clinicId}&select=id,crm_status,caredesk_status`)
const steps = await rest(key, `whatsmedi_journey_steps?journey_id=eq.${expected.journeyId}&select=id,state`)
const audit = await rest(key, `whatsmedi_ai_audit?${account}&correlation_id=eq.${expected.outcomeKey}&select=action,metadata`)
const anonOutcome = await rest(anon, `whatsmedi_outcomes?id=eq.${expected.outcomeId}&select=id`)
const journeyRow = journey.body?.[0]
const serviceRow = service.body?.[0]
const appointmentRow = appointment.body?.[0]
const outcomeRow = outcome.body?.[0]
const attribution = {
  journey: journeyRow?.account_id === expected.accountId && journeyRow?.person_id === expected.personId && journeyRow?.service_id === expected.serviceId && journeyRow?.state === 'OUTCOME_RECORDED' && journeyRow?.owner_user_id === expected.actorId,
  service: serviceRow?.account_id === expected.accountId && serviceRow?.provider_id === expected.providerId && serviceRow?.clinic_id === expected.clinicId,
  provider: provider.body?.length === 1 && provider.body[0].user_id === expected.actorId,
  appointment: appointmentRow?.account_id === expected.accountId && appointmentRow?.provider_id === expected.providerId && appointmentRow?.journey_id === expected.journeyId && appointmentRow?.person_id === expected.personId && appointmentRow?.status === 'completed' && appointmentRow?.metadata?.externalConfirmation === false && appointmentRow?.metadata?.bookingState === 'pending',
  outcome: outcomeRow?.account_id === expected.accountId && outcomeRow?.person_id === expected.personId && outcomeRow?.journey_id === expected.journeyId && outcomeRow?.appointment_id === expected.appointmentId && outcomeRow?.status === 'recorded' && outcomeRow?.metadata?.actorId === expected.actorId && outcomeRow?.metadata?.externalConfirmation === false,
  digitalClinic: digital.body?.length === 1 && digital.body[0].crm_status === 'active' && digital.body[0].caredesk_status === 'active',
  steps: Array.isArray(steps.body) && steps.body.length >= 8,
  audit: audit.body?.[0]?.metadata?.resourceId === expected.outcomeId,
  anonDenied: anonOutcome.status === 401,
}
const pass = Object.values(attribution).every(Boolean)
writeFileSync(new URL('./batch2d-independent-readback.json', import.meta.url), JSON.stringify({
  checkedAt: new Date().toISOString(), runtime: 'separate-node-process-postgrest', host, schemaModified: false, pass, attribution,
}, null, 2))
console.log(JSON.stringify({ host, pass, anonStatus: anonOutcome.status }))
if (!pass) process.exitCode = 1
