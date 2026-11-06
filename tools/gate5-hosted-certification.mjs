/**
 * Bounded, non-production Gate 5 certification runner.
 *
 * It intentionally requires an explicit isolated project declaration and a
 * local Next process that has enabled the guarded Gate 5 no-outbound mode.
 * All records are fresh, synthetic, run-tagged, and retained as audit
 * evidence; the created authentication identities are retired at the end.
 */
import { createHash, createHmac, createCipheriv, randomBytes, randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { createBrowserClient } from '@supabase/ssr'

try {
  process.loadEnvFile('.env.local')
} catch {
  // The caller may have supplied the variables through its process instead.
}

const TARGET_REF = 'kcwfjvyjpypysxqznqnc'
const baseUrl = process.env.GATE5_SYNTHETIC_BASE_URL
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const metaSecret = process.env.GATE5_SYNTHETIC_META_SECRET
const encryptionKey = process.env.GATE5_SYNTHETIC_ENCRYPTION_KEY

function fail(message) {
  throw new Error(message)
}

function assert(condition, message) {
  if (!condition) fail(message)
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

function requireEnvironment() {
  assert(baseUrl?.startsWith('http://127.0.0.1:') || baseUrl?.startsWith('http://localhost:'), 'A local Gate 5 application URL is required')
  assert(url && anonKey && serviceRoleKey, 'Supabase URL, anon key, and server-only service-role key are required')
  assert(metaSecret && metaSecret.length >= 32, 'A local synthetic Meta HMAC secret is required')
  assert(encryptionKey && /^[a-f0-9]{64}$/i.test(encryptionKey), 'A local synthetic 64-hex encryption key is required')
  assert(process.env.GATE7_ISOLATED_SUPABASE_PROJECT_REF === TARGET_REF, 'The explicit isolated project declaration does not match Gate 5')
  const parsed = new URL(url)
  assert(parsed.protocol === 'https:' && parsed.hostname === `${TARGET_REF}.supabase.co`, 'The Supabase target is not the approved synthetic project')
  for (const key of ['DATABASE_URL', 'SUPABASE_DB_URL']) {
    const candidate = process.env[key]
    if (candidate && !/^postgres(?:ql)?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::|\/|$)/i.test(candidate)) {
      fail(`${key} must not point at a remote database during Gate 5 certification`)
    }
  }
}

function encryptForLocalWebhook(plaintext) {
  const normalized = encryptionKey.toLowerCase()
  const key = Buffer.from(normalized, 'hex')
  const keyId = createHash('sha256').update(normalized, 'hex').digest('hex').slice(0, 16)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `v2:${keyId}:${iv.toString('hex')}:${encrypted.toString('hex')}:${tag.toString('hex')}`
}

async function required(result, activity) {
  if (result.error) fail(`${activity}: ${result.error.message}`)
  return result.data
}

async function insert(admin, table, row, activity) {
  return required(await admin.from(table).insert(row), activity)
}

async function update(admin, table, patch, filters, activity) {
  let query = admin.from(table).update(patch)
  for (const [column, value] of Object.entries(filters)) query = query.eq(column, value)
  return required(await query, activity)
}

async function selectRows(admin, table, filters, activity) {
  let query = admin.from(table).select('*')
  for (const [column, value] of Object.entries(filters)) query = query.eq(column, value)
  return required(await query, activity)
}

async function rpc(admin, name, args, activity) {
  return required(await admin.rpc(name, args), activity)
}

async function createSyntheticUser(admin, label, runTag, phone) {
  const password = `${randomBytes(24).toString('base64url')}Aa1!`
  const email = `${label.toLowerCase()}-${runTag.toLowerCase()}@synthetic.invalid`
  const data = await required(
    await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      phone: `+${phone}`,
      phone_confirm: true,
      user_metadata: { synthetic: true, purpose: 'gate5-hosted-certification', run: runTag },
    }),
    `create synthetic ${label} authentication identity`,
  )
  assert(data.user?.id, `Synthetic ${label} authentication identity was not returned`)
  return { id: data.user.id, email, password }
}

async function ensureAccountMembership(admin, user, accountId, accountName, role) {
  const existing = await required(
    await admin.from('profiles').select('id').eq('user_id', user.id).maybeSingle(),
    'read synthetic profile',
  )
  let resolvedAccountId = accountId
  if (role === 'owner') {
    const owned = await required(
      await admin.from('accounts').select('id').eq('owner_user_id', user.id).maybeSingle(),
      'read synthetic owner account',
    )
    if (owned?.id) {
      resolvedAccountId = owned.id
      await update(admin, 'accounts', { name: accountName }, { id: resolvedAccountId }, 'name synthetic owner account')
    } else {
      await insert(admin, 'accounts', { id: accountId, name: accountName, owner_user_id: user.id }, 'create synthetic account')
    }
  } else {
    const account = await required(
      await admin.from('accounts').select('id').eq('id', accountId).maybeSingle(),
      'read synthetic membership account',
    )
    assert(account?.id === accountId, 'Synthetic membership account was not provisioned by its owner')
  }
  const profile = {
    user_id: user.id,
    full_name: `SYNTHETIC ${accountName}`,
    email: user.email,
    role: role === 'owner' ? 'admin' : role,
    account_id: resolvedAccountId,
    account_role: role,
  }
  if (existing?.id) {
    await update(admin, 'profiles', profile, { user_id: user.id }, 'bind synthetic account membership')
  } else {
    await insert(admin, 'profiles', profile, 'create synthetic account membership')
  }
  return resolvedAccountId
}

async function createBrowserSession(email, password) {
  let jar = []
  const client = createBrowserClient(url, anonKey, {
    isSingleton: false,
    cookies: {
      getAll: async () => jar,
      setAll: async (cookies) => {
        for (const cookie of cookies) {
          jar = jar.filter((current) => current.name !== cookie.name)
          if (cookie.value) jar.push({ name: cookie.name, value: cookie.value })
        }
      },
    },
  })
  const signedIn = await client.auth.signInWithPassword({ email, password })
  if (signedIn.error || !signedIn.data.user) fail(`Browser-session login failed: ${signedIn.error?.message ?? 'no user'}`)
  const cookie = jar.map(({ name, value }) => `${name}=${value}`).join('; ')
  assert(cookie.length > 0, 'Browser-session login did not write an application session cookie')
  return { cookie, userId: signedIn.data.user.id }
}

async function localJson(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, options)
  const text = await response.text()
  let body = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = { unparseable: true }
  }
  return { status: response.status, body, raw: text }
}

function signedWebhookPayload({ phoneNumberId, senderPhone, senderName, messageId, text }) {
  const body = JSON.stringify({
    entry: [
      {
        id: `synthetic-waba-${messageId}`,
        changes: [
          {
            field: 'messages',
            value: {
              metadata: { phone_number_id: phoneNumberId },
              contacts: [{ wa_id: senderPhone, profile: { name: senderName } }],
              messages: [{ id: messageId, from: senderPhone, timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body: text } }],
            },
          },
        ],
      },
    ],
  })
  return {
    body,
    signature: `sha256=${createHmac('sha256', metaSecret).update(body).digest('hex')}`,
  }
}

async function submitSignedWebhook(input) {
  const payload = signedWebhookPayload(input)
  return localJson('/api/whatsapp/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-hub-signature-256': payload.signature },
    body: payload.body,
  })
}

async function retireUsers(admin, users) {
  const retired = []
  for (const user of users) {
    const result = await admin.auth.admin.updateUserById(user.id, { ban_duration: '8760h' })
    if (result.error) fail(`Retire synthetic authentication identity: ${result.error.message}`)
    retired.push(user.id)
  }
  return retired
}

async function main() {
  requireEnvironment()
  const admin = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  })
  let userSet = []
  let completed = false
  try {
    const runTag = `G5CERT-${new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14)}-${randomUUID().slice(0, 8)}`
    const suffix = String(Date.now()).slice(-7)
    const seekerPhone = `1555${suffix}`
    const providerPhone = `1556${suffix}`
    const reviewerPhone = `1557${suffix}`
    const foreignPhone = `1558${suffix}`
    const revokedPhone = `1559${suffix}`
    const seeker = await createSyntheticUser(admin, 'seeker', runTag, seekerPhone)
    userSet.push(seeker)
    const providerOwner = await createSyntheticUser(admin, 'provider', runTag, providerPhone)
    userSet.push(providerOwner)
    const reviewer = await createSyntheticUser(admin, 'reviewer', runTag, reviewerPhone)
    userSet.push(reviewer)
    const foreign = await createSyntheticUser(admin, 'foreign', runTag, foreignPhone)
    userSet.push(foreign)
    const revokedStaff = await createSyntheticUser(admin, 'revoked', runTag, revokedPhone)
    userSet.push(revokedStaff)

  const seekerAccountId = await ensureAccountMembership(admin, seeker, randomUUID(), `${runTag} seeker account`, 'owner')
  const providerAccountId = await ensureAccountMembership(admin, providerOwner, randomUUID(), `${runTag} provider account`, 'owner')
  const foreignAccountId = await ensureAccountMembership(admin, foreign, randomUUID(), `${runTag} foreign account`, 'owner')
  await ensureAccountMembership(admin, reviewer, providerAccountId, `${runTag} reviewer`, 'admin')
  await ensureAccountMembership(admin, revokedStaff, providerAccountId, `${runTag} revoked`, 'agent')

  const contactId = randomUUID()
  const conversationId = randomUUID()
  const identityId = randomUUID()
  const phoneNumberId = `synthetic-g5-${randomUUID()}`
  await insert(admin, 'contacts', {
    id: contactId,
    account_id: seekerAccountId,
    user_id: seeker.id,
    name: `${runTag} seeker`,
    phone: `+${seekerPhone}`,
  }, 'create synthetic seeker contact')
  await insert(admin, 'conversations', {
    id: conversationId,
    account_id: seekerAccountId,
    user_id: seeker.id,
    contact_id: contactId,
  }, 'create synthetic seeker conversation')
  await insert(admin, 'whatsmedi_persons', {
    id: seeker.id,
    display_name: `${runTag} seeker`,
  }, 'create synthetic seeker person')
  await insert(admin, 'whatsmedi_whatsapp_identities', {
    id: identityId,
    account_id: seekerAccountId,
    person_id: seeker.id,
    phone_number: seekerPhone,
    status: 'active',
    source: 'whatsapp',
  }, 'create synthetic canonical channel identity')
  await insert(admin, 'whatsmedi_contact_mappings', {
    account_id: seekerAccountId,
    external_contact_id: contactId,
    person_id: seeker.id,
    whatsapp_identity_id: identityId,
    provenance: { synthetic: true, run: runTag, source: 'gate5-hosted-certification' },
  }, 'create synthetic owned contact mapping')
  await insert(admin, 'whatsmedi_person_accounts', {
    account_id: seekerAccountId,
    person_id: seeker.id,
    status: 'active',
  }, 'create synthetic seeker membership')
  await insert(admin, 'whatsmedi_person_authorizations', [
    {
      account_id: seekerAccountId,
      person_id: seeker.id,
      actor_type: 'patient',
      actor_id: seeker.id,
      purpose: 'appointment_booking',
      relationship: 'self',
      status: 'active',
    },
    {
      account_id: seekerAccountId,
      person_id: seeker.id,
      actor_type: 'provider',
      actor_id: seeker.id,
      purpose: 'care_coordination',
      relationship: 'synthetic_fixture_operator',
      status: 'active',
    },
    {
      account_id: seekerAccountId,
      person_id: seeker.id,
      actor_type: 'patient',
      actor_id: seeker.id,
      purpose: 'follow_up',
      relationship: 'self',
      status: 'active',
    },
  ], 'create synthetic purpose-specific consents')
  await insert(admin, 'whatsapp_config', {
    account_id: seekerAccountId,
    user_id: seeker.id,
    phone_number_id: phoneNumberId,
    access_token: encryptForLocalWebhook(`synthetic-inert-${runTag}`),
    status: 'connected',
    connected_at: new Date().toISOString(),
    mirror_inbound_media: false,
  }, 'create synthetic inbound configuration')

  const providerPersonId = providerOwner.id
  const organisationId = randomUUID()
  const clinicId = randomUUID()
  const providerId = randomUUID()
  const serviceId = randomUUID()
  await insert(admin, 'whatsmedi_persons', { id: providerPersonId, display_name: `${runTag} provider` }, 'create synthetic provider person')
  await insert(admin, 'whatsmedi_person_accounts', { account_id: providerAccountId, person_id: providerPersonId, status: 'active' }, 'create synthetic provider membership')
  await insert(admin, 'whatsmedi_organisations', { id: organisationId, account_id: providerAccountId, name: `${runTag} provider organisation` }, 'create synthetic provider organisation')
  await insert(admin, 'whatsmedi_clinics', { id: clinicId, account_id: providerAccountId, organisation_id: organisationId, name: `${runTag} provider clinic` }, 'create synthetic provider clinic')
  await insert(admin, 'whatsmedi_providers', {
    id: providerId,
    account_id: providerAccountId,
    person_id: providerPersonId,
    user_id: providerOwner.id,
    verified_phone: providerPhone,
    mobile_verified_at: new Date().toISOString(),
    professional_verification: 'not_verified',
    active: true,
    participation_status: 'inactive',
  }, 'create synthetic provider')
  await insert(admin, 'whatsmedi_provider_clinics', { account_id: providerAccountId, provider_id: providerId, clinic_id: clinicId, role: 'owner' }, 'link synthetic provider clinic')
  await insert(admin, 'whatsmedi_digital_clinics', { account_id: providerAccountId, clinic_id: clinicId, crm_status: 'active', caredesk_status: 'active' }, 'activate synthetic digital clinic')
  await insert(admin, 'whatsmedi_trial_entitlements', {
    account_id: providerAccountId,
    product: 'digital_clinic',
    status: 'active',
    ends_at: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString(),
  }, 'create synthetic trial entitlement')
  await insert(admin, 'whatsmedi_services', { id: serviceId, account_id: providerAccountId, provider_id: providerId, clinic_id: clinicId, name: `${runTag} consultation`, active: true }, 'create synthetic service area')

  // This is a genuine, active provider in a different synthetic tenant. It
  // proves that a valid provider credential cannot decide another provider's
  // request, rather than merely proving that an arbitrary foreign user fails.
  const foreignOrganisationId = randomUUID()
  const foreignProviderId = randomUUID()
  await insert(admin, 'whatsmedi_persons', { id: foreign.id, display_name: `${runTag} foreign provider` }, 'create synthetic foreign provider person')
  await insert(admin, 'whatsmedi_person_accounts', { account_id: foreignAccountId, person_id: foreign.id, status: 'active' }, 'create synthetic foreign provider membership')
  await insert(admin, 'whatsmedi_organisations', { id: foreignOrganisationId, account_id: foreignAccountId, name: `${runTag} foreign provider organisation` }, 'create synthetic foreign provider organisation')
  await insert(admin, 'whatsmedi_providers', {
    id: foreignProviderId,
    account_id: foreignAccountId,
    person_id: foreign.id,
    user_id: foreign.id,
    verified_phone: foreignPhone,
    mobile_verified_at: new Date().toISOString(),
    professional_verification: 'verified',
    active: true,
    participation_status: 'inactive',
  }, 'create synthetic foreign provider')

  const location = `${runTag}-LOCATION`
  const slotStart = new Date(Date.now() + 4 * 60 * 60 * 1000)
  const slotEnd = new Date(slotStart.getTime() + 30 * 60 * 1000)
  const secondStart = new Date(slotStart.getTime() + 60 * 60 * 1000)
  const secondEnd = new Date(secondStart.getTime() + 30 * 60 * 1000)
  const commandKey = (suffixPart) => `${runTag}-${suffixPart}`.slice(0, 190)
  const manage = async (actorId, operation, input, key) =>
    rpc(admin, 'whatsmedi_supply_manage', {
      p_account: providerAccountId,
      p_actor: actorId,
      p_key: key,
      p_operation: operation,
      p_input: input,
    }, `manage synthetic supply ${operation}`)
  await manage(providerOwner.id, 'participate', { providerId, active: true, evidenceReference: `${runTag} synthetic participation` }, commandKey('participate'))
  await manage(reviewer.id, 'verify', { providerId, verified: true, evidenceReference: `${runTag} independent synthetic review`, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() }, commandKey('verify'))
  await manage(providerOwner.id, 'capability', { providerId, serviceId, capability: 'consultation', location, deliveryMode: 'clinic', durationMinutes: 30 }, commandKey('capability'))
  await manage(providerOwner.id, 'offering', { providerId, serviceId, terms: `${runTag} request-only synthetic service`, priceMinor: 0, currency: 'INR', active: true }, commandKey('offering'))
  await manage(providerOwner.id, 'slot', { providerId, serviceId, startsAt: slotStart.toISOString(), endsAt: slotEnd.toISOString(), timezone: 'Asia/Kolkata', capacity: 1 }, commandKey('slot-one'))
  await manage(providerOwner.id, 'slot', { providerId, serviceId, startsAt: secondStart.toISOString(), endsAt: secondEnd.toISOString(), timezone: 'Asia/Kolkata', capacity: 1 }, commandKey('slot-two'))

  const match = async (from, to, correlationId) => rpc(admin, 'whatsmedi_marketplace_match', {
    p_account: seekerAccountId,
    p_actor: seeker.id,
    p_person: seeker.id,
    p_input: { capability: 'consultation', location, deliveryMode: 'clinic', from, to, correlationId },
  }, 'match synthetic verified supply')

  await update(admin, 'whatsmedi_providers', { active: false }, { id: providerId }, 'deactivate synthetic provider for denial')
  assert((await match(slotStart.toISOString(), slotEnd.toISOString(), `${runTag}-inactive`)).length === 0, 'Inactive provider was returned by the marketplace')
  await update(admin, 'whatsmedi_providers', { active: true }, { id: providerId }, 'restore synthetic provider activity')
  await update(admin, 'whatsmedi_providers', { professional_verification: 'not_verified' }, { id: providerId }, 'remove synthetic verification for denial')
  assert((await match(slotStart.toISOString(), slotEnd.toISOString(), `${runTag}-unverified`)).length === 0, 'Unverified provider was returned by the marketplace')
  await update(admin, 'whatsmedi_providers', { professional_verification: 'verified' }, { id: providerId }, 'restore synthetic verification')

  const matches = await match(slotStart.toISOString(), slotEnd.toISOString(), `${runTag}-qualified`)
  assert(Array.isArray(matches) && matches.length === 1, 'Expected exactly one qualified provider match')
  const qualified = matches[0]
  assert(qualified.providerId === providerId && qualified.serviceId === serviceId && qualified.matchId, 'Qualified match attribution is invalid')

  const messageId = `wamid.synthetic.${randomUUID()}`
  const idempotencyKey = `${runTag}-request`
  const commandText = `/health supply.appointment ${JSON.stringify({ providerId, serviceId, scheduledAt: qualified.startsAt, appointmentType: qualified.serviceName, confirmed: true, idempotencyKey, actionId: 'appointment.create', matchId: qualified.matchId })}`
  const inbound = { phoneNumberId, senderPhone: seekerPhone, senderName: `${runTag} seeker`, messageId, text: commandText }
  const deliveries = await Promise.all([submitSignedWebhook(inbound), submitSignedWebhook(inbound), submitSignedWebhook(inbound)])
  assert(deliveries.every((delivery) => delivery.status === 200), `Signed Gate 5 delivery did not acknowledge safely: ${deliveries.map((delivery) => delivery.status).join(',')}`)
  const replay = await submitSignedWebhook(inbound)
  assert(replay.status === 200, 'Signed Gate 5 replay did not acknowledge safely')

  const requests = await selectRows(admin, 'whatsmedi_provider_requests', { correlation_id: messageId }, 'read authoritative provider request')
  assert(requests.length === 1, `Expected one durable provider request, received ${requests.length}`)
  const providerRequest = requests[0]
  assert(providerRequest.account_id === seekerAccountId && providerRequest.provider_account_id === providerAccountId && providerRequest.provider_id === providerId && providerRequest.state === 'reserved', 'Durable provider request attribution is invalid')
  const executions = await selectRows(admin, 'whatsmedi_action_executions', { idempotency_key: idempotencyKey }, 'read authoritative execution')
  assert(executions.length === 1 && executions[0].status === 'completed', 'Gate 5 execution was not durably completed')

  const unauthenticated = await localJson('/api/provider/requests')
  assert(unauthenticated.status === 401, `Unauthenticated provider inbox was not denied (${unauthenticated.status})`)
  const invalidSession = await localJson('/api/provider/requests', { headers: { cookie: 'sb-synthetic-auth-token=forged' } })
  assert([401, 403].includes(invalidSession.status), `Invalid provider session was not denied (${invalidSession.status})`)
  const providerSession = await createBrowserSession(providerOwner.email, providerOwner.password)
  const seekerSession = await createBrowserSession(seeker.email, seeker.password)
  const foreignSession = await createBrowserSession(foreign.email, foreign.password)
  const reviewerSession = await createBrowserSession(reviewer.email, reviewer.password)
  const revokedSession = await createBrowserSession(revokedStaff.email, revokedStaff.password)
  const inbox = await localJson('/api/provider/requests', { headers: { cookie: providerSession.cookie } })
  const matchingInboxRows = Array.isArray(inbox.body)
    ? inbox.body.filter((row) => row.requestId === providerRequest.id).length
    : 0
  assert(inbox.status === 200 && matchingInboxRows === 1, `Authenticated provider inbox did not expose exactly one authorized request (status=${inbox.status}, matching=${matchingInboxRows}, body=${inbox.raw.slice(0, 300)})`)
  assert(!inbox.raw.includes(serviceRoleKey), 'Provider inbox exposed a server-only credential')
  const inboxRequest = inbox.body.find((row) => row.requestId === providerRequest.id)
  const sameAccountNonProvider = await localJson('/api/provider/requests', { headers: { cookie: reviewerSession.cookie } })
  assert([401, 403].includes(sameAccountNonProvider.status), `Same-account non-provider was not denied (${sameAccountNonProvider.status})`)

  const wrongProvider = await localJson('/api/provider/requests', {
    method: 'POST',
    headers: { cookie: foreignSession.cookie, 'content-type': 'application/json', 'idempotency-key': `${runTag}-foreign` },
    body: JSON.stringify({ requestId: providerRequest.id, version: inboxRequest.version, state: 'accepted', evidence: `${runTag} forged foreign decision` }),
  })
  assert([401, 403].includes(wrongProvider.status), `Foreign tenant was not denied (${wrongProvider.status})`)
  const forgedProvider = await localJson('/api/provider/requests', {
    method: 'POST',
    headers: { cookie: providerSession.cookie, 'content-type': 'application/json', 'idempotency-key': `${runTag}-forged-provider` },
    body: JSON.stringify({ requestId: providerRequest.id, version: inboxRequest.version, state: 'accepted', evidence: `${runTag} forged provider`, providerId: randomUUID() }),
  })
  assert(forgedProvider.status === 400, `Client-supplied provider identity was not rejected (${forgedProvider.status})`)
  const forgedAccount = await localJson('/api/provider/requests', {
    method: 'POST',
    headers: { cookie: providerSession.cookie, 'content-type': 'application/json', 'idempotency-key': `${runTag}-forged-account` },
    body: JSON.stringify({ requestId: providerRequest.id, version: inboxRequest.version, state: 'accepted', evidence: `${runTag} forged account`, accountId: foreignAccountId }),
  })
  assert(forgedAccount.status === 403, `Client-supplied cross-tenant account was not rejected (${forgedAccount.status})`)
  await required(await admin.from('profiles').delete().eq('user_id', revokedStaff.id), 'revoke synthetic staff membership')
  const revoked = await localJson('/api/provider/requests', { headers: { cookie: revokedSession.cookie } })
  assert([401, 403].includes(revoked.status), `Revoked staff was not denied (${revoked.status})`)

  const decisionKey = `${runTag}-accept`
  const decisionPayload = { requestId: providerRequest.id, version: inboxRequest.version, state: 'accepted', evidence: `${runTag} synthetic provider acceptance` }
  const accepted = await localJson('/api/provider/requests', {
    method: 'POST',
    headers: { cookie: providerSession.cookie, 'content-type': 'application/json', 'idempotency-key': decisionKey },
    body: JSON.stringify(decisionPayload),
  })
  assert(accepted.status === 200 && accepted.body?.state === 'accepted', `Authenticated provider decision failed (${accepted.status})`)
  const duplicateDecision = await localJson('/api/provider/requests', {
    method: 'POST',
    headers: { cookie: providerSession.cookie, 'content-type': 'application/json', 'idempotency-key': decisionKey },
    body: JSON.stringify(decisionPayload),
  })
  assert(duplicateDecision.status === 200 && duplicateDecision.body?.state === 'accepted', `Duplicate provider decision was not idempotent (${duplicateDecision.status})`)

  const seekerStatus = await localJson(`/api/seeker/requests/${providerRequest.id}`, {
    headers: { cookie: seekerSession.cookie },
  })
  assert(
    seekerStatus.status === 200 &&
      seekerStatus.body?.state === 'accepted' &&
      seekerStatus.body?.correlationId === messageId &&
      Array.isArray(seekerStatus.body?.healthMap) &&
      seekerStatus.body.healthMap.length === 1,
    `Authenticated seeker status did not expose the authoritative request (${seekerStatus.status})`
  )
  const foreignSeekerStatus = await localJson(`/api/seeker/requests/${providerRequest.id}`, {
    headers: { cookie: foreignSession.cookie },
  })
  assert(foreignSeekerStatus.status === 403, `Foreign seeker status was not denied (${foreignSeekerStatus.status})`)

  const finalRequest = (await selectRows(admin, 'whatsmedi_provider_requests', { id: providerRequest.id }, 'read final provider request'))[0]
  const finalAppointment = (await selectRows(admin, 'whatsmedi_appointments', { id: providerRequest.id }, 'read final appointment'))[0]
  const eventRows = await selectRows(admin, 'whatsmedi_health_events', { source_reference: providerRequest.id }, 'read Health OS provider event')
  const decisionCommands = await selectRows(admin, 'whatsmedi_operational_commands', { command_key: decisionKey }, 'read provider decision idempotency record')
  const auditRows = await selectRows(admin, 'whatsmedi_ai_audit', { correlation_id: messageId }, 'read Gate 5 audit lineage')
  assert(finalRequest.state === 'accepted' && finalRequest.version === 2, 'Provider decision was not durably projected')
  assert(finalAppointment.metadata?.bookingState === 'accepted', 'Appointment projection does not contain the provider decision')
  const acceptedEvent = eventRows.find(
    (event) => event.event_type === 'provider_operational_state' && event.metadata?.providerState === 'accepted',
  )
  assert(acceptedEvent, 'Health OS accepted provider-event lineage is missing')
  assert(decisionCommands.length === 1 && decisionCommands[0].operation === 'provider.decide', 'Provider decision idempotency record is missing')
  assert(auditRows.some((row) => row.action === 'healthcare.action.claimed') && auditRows.some((row) => row.action === 'healthcare.action.finished'), 'Gate 5 audit lineage is incomplete')
  const seekerMessages = await selectRows(admin, 'messages', {
    conversation_id: conversationId,
    message_id: `wm-internal:g5-return:${providerRequest.id}:2`,
  }, 'read durable seeker return record')
  assert(
    seekerMessages.length === 1 &&
      seekerMessages[0].sender_type === 'bot' &&
      typeof seekerMessages[0].content_text === 'string' &&
      seekerMessages[0].content_text.includes('Provider accepted your request'),
    'Provider decision did not create exactly one durable seeker return record'
  )
  const decisionFollowUps = await selectRows(admin, 'whatsmedi_follow_ups', {
    account_id: seekerAccountId,
    person_id: seeker.id,
    appointment_id: providerRequest.id,
  }, 'read synchronized Gate 5 follow-up')
  assert(
    decisionFollowUps.length === 1 &&
      decisionFollowUps[0].status === 'scheduled' &&
      decisionFollowUps[0].metadata?.gate5ProviderDecision?.state === 'accepted' &&
      decisionFollowUps[0].metadata?.gate5ProviderDecision?.version === 2 &&
      decisionFollowUps[0].metadata?.gate5ProviderDecision?.correlationId === messageId,
    'Gate 5 provider decision did not synchronize the governed seeker follow-up'
  )
  const foreignEffects = await selectRows(admin, 'whatsmedi_provider_requests', { provider_account_id: foreignAccountId }, 'read foreign provider requests')
  assert(foreignEffects.length === 0, 'Foreign tenant received a provider request')

  const secondMatches = await match(secondStart.toISOString(), secondEnd.toISOString(), `${runTag}-revocation-match`)
  assert(Array.isArray(secondMatches) && secondMatches.length === 1, 'Expected a fresh synthetic match before consent revocation')
  await update(admin, 'whatsmedi_person_authorizations', { status: 'revoked' }, {
    account_id: seekerAccountId,
    person_id: seeker.id,
    actor_type: 'patient',
    actor_id: seeker.id,
    purpose: 'appointment_booking',
  }, 'revoke synthetic appointment consent')
  const revokedMessageId = `wamid.synthetic.${randomUUID()}`
  const revokedCommand = `/health supply.appointment ${JSON.stringify({ providerId, serviceId, scheduledAt: secondMatches[0].startsAt, appointmentType: secondMatches[0].serviceName, confirmed: true, idempotencyKey: `${runTag}-revoked`, actionId: 'appointment.create', matchId: secondMatches[0].matchId })}`
  const revokedConsentResponse = await submitSignedWebhook({ phoneNumberId, senderPhone: seekerPhone, senderName: `${runTag} seeker`, messageId: revokedMessageId, text: revokedCommand })
  assert(revokedConsentResponse.status === 200, `Revoked-consent webhook did not safely acknowledge (${revokedConsentResponse.status})`)
  const requestsAfterRevocation = await selectRows(admin, 'whatsmedi_provider_requests', { correlation_id: revokedMessageId }, 'read revoked-consent provider requests')
  const deniedAudit = await selectRows(admin, 'whatsmedi_ai_audit', { correlation_id: revokedMessageId }, 'read revoked-consent audit')
  assert(requestsAfterRevocation.length === 0, 'Revoked consent produced a provider request')
  assert(deniedAudit.some((row) => row.action === 'healthcare.action.denied'), 'Revoked consent denial was not audited')
  const revokedSeekerStatus = await localJson(`/api/seeker/requests/${providerRequest.id}`, {
    headers: { cookie: seekerSession.cookie },
  })
  assert(revokedSeekerStatus.status === 403, `Revoked seeker consent still exposed status (${revokedSeekerStatus.status})`)

  const retiredUserIds = await retireUsers(admin, userSet)
  completed = true
  process.stdout.write(`${JSON.stringify({
    runTag,
    target: TARGET_REF,
    webhook: { concurrentStatuses: deliveries.map((delivery) => delivery.status), replayStatus: replay.status, durableProviderRequestCount: requests.length },
    http: { unauthenticatedProviderStatus: unauthenticated.status, invalidSessionStatus: invalidSession.status, providerInboxStatus: inbox.status, sameAccountNonProviderStatus: sameAccountNonProvider.status, wrongProviderStatus: wrongProvider.status, forgedProviderStatus: forgedProvider.status, forgedAccountStatus: forgedAccount.status, revokedStaffStatus: revoked.status, acceptedDecisionStatus: accepted.status, duplicateDecisionStatus: duplicateDecision.status, seekerStatus: seekerStatus.status, foreignSeekerStatus: foreignSeekerStatus.status, revokedConsentStatus: revokedConsentResponse.status, revokedSeekerStatus: revokedSeekerStatus.status },
    durable: { executionId: executions[0].id, providerRequestId: providerRequest.id, healthEventId: acceptedEvent.id, decisionCommandKey: decisionKey, seekerMessageId: seekerMessages[0].id, seekerMessageCount: seekerMessages.length, followUpId: decisionFollowUps[0].id, followUpStatus: decisionFollowUps[0].status, auditActions: auditRows.map((row) => row.action).sort(), foreignProviderRequestCount: foreignEffects.length },
    retiredSyntheticAuthUserIds: retiredUserIds,
  }, null, 2)}\n`)
  } finally {
    if (!completed && userSet.length) {
      try {
        await retireUsers(admin, userSet)
      } catch (error) {
        console.error(`Synthetic auth retirement after failed certification: ${errorMessage(error)}`)
      }
    }
  }
}

main().catch((error) => {
  process.stderr.write(`GATE5_HOSTED_CERTIFICATION_FAILED: ${errorMessage(error)}\n`)
  process.exitCode = 1
})
