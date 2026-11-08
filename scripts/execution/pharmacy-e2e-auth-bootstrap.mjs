import { randomBytes, randomUUID } from 'node:crypto';
import nextEnv from '@next/env';
import { createClient } from '@supabase/supabase-js';

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());
const accountId = 'f61d52be-b2b1-459d-8dc9-0397db49c31d';
const foreignAccountId = process.env.PHARMACY_E2E_FOREIGN_ACCOUNT_ID;
const password = () => randomBytes(24).toString('base64url') + 'Aa9!';

export async function bootstrapPharmacyE2EActors() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceKey) throw new Error('BOOTSTRAP_CONFIG_MISSING');
  if (!url.includes('kcwfjvyjpypysxqznqnc.supabase.co') || process.env.WHATSMEDI_E2E_TARGET !== 'preview') throw new Error('BOOTSTRAP_TARGET_NOT_PREVIEW');
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const runId = 'pharmacy-e2e-' + randomUUID();
  const isNetworkFailure = (error) => {
    const text = String(error?.message ?? error ?? '').toUpperCase();
    return ['ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'EAI_AGAIN', 'FETCH_FAILED', 'NETWORK'].some((code) => text.includes(code));
  };
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function verifySignIn(client, email, secret, expectedUserId) {
    let lastNetwork;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const signed = await client.auth.signInWithPassword({ email, password: secret });
        if (signed.error || !signed.data.session) throw new Error(`AUTH_SIGNIN_FAILED:${signed.error?.code ?? signed.error?.message ?? 'unknown'}`);
        const identity = await client.auth.getUser();
        if (identity.error) {
          if (isNetworkFailure(identity.error)) throw new Error(`AUTH_NETWORK_FAILED:${identity.error.message ?? 'identity_read'}`);
          throw new Error(`AUTH_IDENTITY_READ_FAILED:${identity.error.code ?? 'unknown'}`);
        }
        if (identity.data.user?.id !== expectedUserId) throw new Error('AUTH_IDENTITY_MISMATCH');
        return signed.data.session;
      } catch (error) {
        if (!isNetworkFailure(error)) throw error;
        lastNetwork = error;
        if (attempt < 2) await wait(150 * (2 ** attempt));
      }
    }
    throw new Error(`AUTH_NETWORK_FAILED:${lastNetwork?.message ?? 'verification_unavailable'}`);
  }
  async function findUser(email) {
    for (let page = 1; page <= 20; page += 1) {
      const listed = await admin.auth.admin.listUsers({ page, perPage: 100 });
      if (listed.error) throw new Error('AUTH_LIST_FAILED:' + (listed.error.code ?? 'unknown'));
      const user = listed.data.users.find((candidate) => candidate.email === email);
      if (user) return user;
      if (listed.data.users.length < 100) break;
    }
    return null;
  }
  async function createActor(role, actorAccountId = accountId) {
  let existingFixtureUser = null;
  if (role === 'owner-seeker') {
    const fixture = await admin.from('wm_bridge_bindings').select('customer_id').eq('account_id', actorAccountId).eq('active', true).limit(1).maybeSingle();
    if (fixture.error) throw new Error('AUTH_FIXTURE_LOOKUP_FAILED:' + (fixture.error.code ?? 'unknown'));
    if (fixture.data?.customer_id) {
      const contact = await admin.from('contacts').select('user_id').eq('id', fixture.data.customer_id).maybeSingle();
      if (contact.error) throw new Error('AUTH_FIXTURE_CONTACT_LOOKUP_FAILED:' + (contact.error.code ?? 'unknown'));
      if (contact.data?.user_id) {
        const resolved = await admin.auth.admin.getUserById(contact.data.user_id);
        if (resolved.error || !resolved.data.user || resolved.data.user.user_metadata?.synthetic !== true) throw new Error('AUTH_FIXTURE_USER_NOT_SYNTHETIC');
        existingFixtureUser = resolved.data.user;
      }
    }
  }
  const email = existingFixtureUser?.email ?? `pharmacy-e2e-${role}@example.invalid`;
  const secret = password();
  let user = existingFixtureUser ?? await findUser(email);
  const reused = Boolean(user);
  if (!user) {
    const created = await admin.auth.admin.createUser({ email, password: secret, email_confirm: true, user_metadata: { synthetic: true, pharmacy_e2e: 'pharmacy-e2e', actor_role: role } });
    if (created.error || !created.data.user) throw new Error('AUTH_CREATE_FAILED:' + (created.error?.code ?? 'unknown'));
    user = created.data.user;
  } else {
    const updatedAuth = await admin.auth.admin.updateUserById(user.id, { password: secret, email_confirm: true, user_metadata: { ...(user.user_metadata ?? {}), synthetic: true, actor_role: role } });
    if (updatedAuth.error || !updatedAuth.data.user) throw new Error('AUTH_UPDATE_FAILED:' + (updatedAuth.error?.code ?? 'unknown'));
    user = updatedAuth.data.user;
  }
  const updated = await admin.from('profiles').update({ account_id: actorAccountId, account_role: role === 'pharmacist' ? 'agent' : 'viewer' }).eq('user_id', user.id).select('user_id,account_id,account_role').single();
  if (updated.error || !updated.data) throw new Error('PROFILE_BIND_FAILED:' + (updated.error?.code ?? 'unknown'));
  const client = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const session = await verifySignIn(client, email, secret, user.id);
  return { userId: user.id, accountId: actorAccountId, accountRole: updated.data.account_role, reused, tokenPresent: true, expiresAt: session.expires_at ?? null, session, client };
  }

  async function provisionMarketplaceSubject(actor) {
    const { data, error } = await admin.rpc('whatsmedi_seeker_person_provision_self', {
      p_account: actor.accountId,
      p_actor: actor.userId,
      p_key: `pharmacy-e2e-marketplace-${actor.accountId}-${actor.userId}`,
      p_purpose: 'appointment_booking',
      p_consent_version: 'pharmacy-e2e-preview-v1',
    });
    if (error || !data?.personId) throw new Error(`MARKETPLACE_SUBJECT_PROVISION_FAILED:${error?.code ?? 'unknown'}`);
    return { ...actor, personId: data.personId, subjectProvision: data };
  }

  async function ensurePreviewSupplyFixture(actor, providerUserId) {
    let providerQuery = admin.from('whatsmedi_providers').select('id,user_id,active,participation_status').eq('account_id', actor.accountId).eq('active', true).eq('participation_status', 'active');
    if (providerUserId) providerQuery = providerQuery.eq('user_id', providerUserId);
    const provider = await providerQuery.limit(1).maybeSingle();
    if (provider.error || !provider.data?.id || !provider.data.user_id) throw new Error(`MARKETPLACE_PROVIDER_FIXTURE_MISSING:${provider.error?.code ?? 'not_found'}`);
    const service = await admin.from('whatsmedi_services').select('id,provider_id,active,duration_minutes').eq('account_id', actor.accountId).eq('provider_id', provider.data.id).eq('active', true).limit(1).maybeSingle();
    if (service.error || !service.data?.id) throw new Error(`MARKETPLACE_SERVICE_FIXTURE_MISSING:${service.error?.code ?? 'not_found'}`);
    const offering = await admin.from('whatsmedi_marketplace_offerings').select('id,active').eq('service_id', service.data.id).eq('active', true).limit(1).maybeSingle();
    if (offering.error) throw new Error(`MARKETPLACE_OFFERING_LOOKUP_FAILED:${offering.error.code ?? 'unknown'}`);
    if (!offering.data) {
      const createdOffering = await admin.rpc('whatsmedi_supply_manage', {
        p_account: actor.accountId,
        p_actor: provider.data.user_id,
        p_key: `pharmacy-e2e-offering-${service.data.id}`,
        p_operation: 'offering',
        p_input: { providerId: provider.data.id, serviceId: service.data.id, terms: 'Synthetic Preview E2E only', priceMinor: 12345, currency: 'INR', active: true },
      });
      if (createdOffering.error || !createdOffering.data?.offeringId) throw new Error(`MARKETPLACE_OFFERING_CREATE_FAILED:${createdOffering.error?.code ?? 'unknown'}`);
    }
    const existing = await admin.from('whatsmedi_supply_slots').select('id,service_id,starts_at,ends_at,timezone,state,capacity,version').eq('service_id', service.data.id).eq('state', 'open').gt('starts_at', new Date().toISOString()).order('starts_at', { ascending: true }).limit(1).maybeSingle();
    if (existing.error) throw new Error(`MARKETPLACE_SLOT_LOOKUP_FAILED:${existing.error.code ?? 'unknown'}`);
    let slot = existing.data;
    if (!slot) {
      const startsAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const endsAt = new Date(Date.now() + (60 + Number(service.data.duration_minutes ?? 30)) * 60 * 1000).toISOString();
      const created = await admin.rpc('whatsmedi_supply_manage', {
        p_account: actor.accountId,
        p_actor: provider.data.user_id,
        p_key: `pharmacy-e2e-slot-${service.data.id}`,
        p_operation: 'slot',
        p_input: { providerId: provider.data.id, serviceId: service.data.id, startsAt, endsAt, timezone: 'Asia/Kolkata', capacity: 10 },
      });
      if (created.error || !created.data?.slotId) throw new Error(`MARKETPLACE_SLOT_CREATE_FAILED:${created.error?.code ?? 'unknown'}`);
      slot = { id: created.data.slotId, service_id: service.data.id, starts_at: startsAt, ends_at: endsAt, timezone: 'Asia/Kolkata', state: 'open', capacity: 10, version: 1 };
    }
    return { provider: provider.data, service: service.data, slot };
  }

  if (!foreignAccountId || foreignAccountId === accountId) throw new Error('BOOTSTRAP_ACTOR_ISOLATION_FAILED');
  const owner = await provisionMarketplaceSubject(await createActor('owner-seeker', accountId));
  const foreign = await provisionMarketplaceSubject(await createActor('foreign-seeker', foreignAccountId));
  const pharmacist = await createActor('pharmacist');
  if (owner.userId === foreign.userId || owner.accountId === foreign.accountId || pharmacist.userId === owner.userId || pharmacist.userId === foreign.userId) throw new Error('BOOTSTRAP_ACTOR_ISOLATION_FAILED');
  const marketplaceFixture = await ensurePreviewSupplyFixture(owner, pharmacist.userId);
  return { runId, owner, foreign, pharmacist, marketplaceFixture };
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1].replaceAll('\\', '/')}`) {
  const actors = await bootstrapPharmacyE2EActors();
  console.log(JSON.stringify({
    runId: actors.runId,
    owner: { userId: actors.owner.userId, accountId: actors.owner.accountId, personId: actors.owner.personId, reused: actors.owner.reused },
    foreign: { userId: actors.foreign.userId, accountId: actors.foreign.accountId, personId: actors.foreign.personId, reused: actors.foreign.reused },
    pharmacist: { userId: actors.pharmacist.userId, accountId: actors.pharmacist.accountId, reused: actors.pharmacist.reused },
    marketplaceFixture: { providerId: actors.marketplaceFixture.provider.id, serviceId: actors.marketplaceFixture.service.id, slotId: actors.marketplaceFixture.slot.id },
  }));
}
