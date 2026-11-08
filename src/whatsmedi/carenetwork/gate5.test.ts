import { beforeAll, afterAll, it, expect, vi } from 'vitest';
import { randomUUID, createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createOperationalDatabase } from '../operations/testing/database';
import {
  authorizeAccountAccess,
  type AccountAuthorization,
} from '../operations/account-authorization';
import { operate } from '../operations/service';
import {
  manageSupply,
  providerDecision,
  providerInbox,
  providerRequestAction,
  seekerClarificationReply,
} from './service';
import { matchSupply, type MarketplaceMatch } from '../marketplace/service';
import {
  createGate5Runtime,
  Gate5AppointmentAdapter,
} from '../medcaregpt/gate5-runtime';
import { handleSignedGate4Inbound } from '../medcaregpt/gate4-signed-inbound';
import { readGate5NextLoop } from '../medcaregpt/gate5-next-readback';
import type { PersonId } from '../identity/types';
import { HealthEngagementService } from '../health-os/engagement-candidates';
import { SupabaseHealthEngagementRepository } from '../health-os/supabase-engagement-candidate-repository';

let f: Awaited<ReturnType<typeof createOperationalDatabase>>,
  actor: AccountAuthorization,
  reviewer: AccountAuthorization,
  foreign: AccountAuthorization;
const account = randomUUID(),
  user = randomUUID(),
  reviewerId = randomUUID(),
  other = randomUUID(),
  secret = randomUUID();
let provider: Record<string, string>,
  service: Record<string, string>,
  entry: Record<string, string>;
const starts = new Date(Date.now() + 86400000).toISOString(),
  ends = new Date(Date.parse(starts) + 1800000).toISOString();
const requirement = {
  capability: 'consultation',
  location: 'TEST-CLINIC',
  deliveryMode: 'clinic' as const,
  from: starts,
  to: ends,
  correlationId: 'synthetic-g5',
};
const manage = (operation: string, input: Record<string, unknown>) =>
  manageSupply(f.db, actor, randomUUID(), operation, {
    providerId: provider.providerId,
    serviceId: service.serviceId,
    ...input,
  });
const matches = () => matchSupply(f.db, actor, entry.personId, entry.personId, requirement);
beforeAll(async () => {
  f = await createOperationalDatabase();
  for (const name of [
    '20260927110000_whatsmedi_gate4_operational_execution.sql',
    '20261003120000_whatsmedi_gate5_supply.sql',
    '20261101150000_whatsmedi_gate5_account_safe.sql',
    '20261103180000_whatsmedi_gate5_recovery.sql',
    '20261104153000_whatsmedi_provider_request_actions.sql',
    '20261104190000_whatsmedi_gate5_category_service_binding.sql',
    '20261105010000_caregiver_authority.sql',
    '20261105070000_seeker_person_provisioning_and_selection.sql',
    '20261105020000_whatsmedi_medication_reminders.sql',
    '20261105030000_health_os_engagement_candidates.sql',
    '20261105051000_provider_response_engagement_admissions.sql',
    '20261105220000_gate5_binding_consent_resolution.sql',
    '20261105221000_gate5_subject_actor_resolution.sql',
  ])
    await f.sql().exec(await readFile('supabase/migrations/' + name, 'utf8'));
  await f
    .sql()
    .query(
      "insert into auth.users values($1,'12025550191',now()),($2,'12025550192',now())",
      [user, reviewerId]
    );
  await f
    .sql()
    .query('insert into auth.users values($1,$2,now())', [
      randomUUID(),
      '12025550196',
    ]);
  const otherOwner = (
    await f.sql().query<{ id: string }>("select id from auth.users where phone='12025550196'")
  ).rows[0].id;
  await f
    .sql()
    .query('insert into accounts(id,owner_user_id) values($1,$2),($3,$4)', [
      account,
      user,
      other,
      otherOwner,
    ]);
  await f
    .sql()
    .query(
      "insert into profiles values($1,$2,'owner'),($3,$2,'admin'),($4,$5,'owner')",
      [user, account, reviewerId, otherOwner, other]
    );
  actor = await authorizeAccountAccess(f.db, {
    userId: user,
    requestedAccountId: account,
  });
  reviewer = await authorizeAccountAccess(f.db, {
    userId: reviewerId,
    requestedAccountId: account,
  });
  foreign = await authorizeAccountAccess(f.db, {
    userId: otherOwner,
    requestedAccountId: other,
  });
  provider = await operate(f.db, actor, randomUUID(), 'provision', {
    displayName: 'SYNTHETIC G5 provider',
    organisationName: 'SYNTHETIC G5',
    clinicName: 'SYNTHETIC G5',
  });
  service = await operate(f.db, actor, randomUUID(), 'service', {
    providerId: provider.providerId,
    clinicId: provider.clinicId,
    name: 'SYNTHETIC consultation',
  });
  entry = await operate(f.db, actor, randomUUID(), 'entry', {
    name: 'SYNTHETIC seeker',
    phone: '12025550193',
  });
  // The governed action contract deliberately requires actor_id (the resolved
  // person identity) to resolve to auth.users. Provision that development-only
  // identity before claiming the action.
  await f.sql().query(
    "insert into auth.users(id,phone,phone_confirmed_at) values($1,'12025550193',now()) on conflict (id) do nothing",
    [entry.personId]
  );
  await operate(f.db, actor, randomUUID(), 'consent', {
    personId: entry.personId,
    purpose: 'care_coordination',
    channel: 'synthetic_fixture',
    evidenceReference: 'g5-test',
  });
  // Gate 1 claims resolve through the independent WhatsMedi mapping boundary.
  // The legacy identity resolver intentionally preserves its historical row;
  // mirror that fixture row into the owned mapping used by governed actions.
  await f.sql().query(
    `insert into whatsmedi_contact_mappings
       (account_id, external_contact_id, person_id, whatsapp_identity_id)
     select account_id, wacrm_contact_id::text, person_id, whatsapp_identity_id
       from whatsmedi_wacrm_contact_mappings
      where account_id=$1 and wacrm_contact_id=$2
     on conflict (account_id, external_contact_id) do nothing`,
    [account, entry.contactId]
  );
  await f
    .sql()
    .query(
      "insert into whatsmedi_person_authorizations(id,account_id,person_id,actor_type,actor_id,purpose,relationship) values($1,$2,$3::uuid,'patient',$3::text,'appointment_booking','self')",
      [randomUUID(), account, entry.personId]
    );
  await manage('participate', {
    active: true,
    evidenceReference: 'SYNTHETIC participation only',
  });
  await manageSupply(f.db, reviewer, randomUUID(), 'verify', {
    providerId: provider.providerId,
    verified: true,
    evidenceReference: 'SYNTHETIC verification only',
    expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
  });
  await manage('capability', {
    capability: 'consultation',
    deliveryMode: 'clinic',
    location: 'TEST-CLINIC',
    durationMinutes: 30,
  });
  await manage('offering', {
    terms: 'SYNTHETIC no service delivery',
    priceMinor: 0,
    currency: 'INR',
  });
  await manage('slot', {
    startsAt: starts,
    endsAt: ends,
    timezone: 'Asia/Kolkata',
    capacity: 1,
  });
  // Every provider action below must pass the same independently reviewed
  // service binding that production uses; no test can rely on a caller type.
  await setVerifiedCategory('IMAGING_CENTRE');
  await bindProviderServicePolicy('imaging_booking');
  vi.stubEnv('META_APP_SECRET', secret);
  await f
    .sql()
    .query(
      "insert into whatsapp_config values($1,'gate5-test-channel','connected')",
      [account]
    );
}, 30000);
afterAll(async () => {
  vi.unstubAllEnvs();
  await f?.close();
});
async function execute(match: MarketplaceMatch, key = randomUUID()) {
  return createGate5Runtime(f.db).execute({
    contact: {
      accountId: account,
      externalContactId: entry.contactId,
      phone: '12025550193',
      name: 'SYNTHETIC seeker',
      source: 'whatsapp',
    },
    actorId: entry.contactId,
    correlationId: key,
    idempotencyKey: key,
    actionId: 'appointment.create',
    providerId: match.providerId,
    serviceId: match.serviceId,
    matchId: match.matchId,
    scheduledAt: match.startsAt,
    appointmentType: match.serviceName,
    userConfirmed: true,
  });
}
async function createGovernedProviderRequest(daysFromNow: number) {
  const start = Date.now() + daysFromNow * 86400000;
  await manage('slot', {
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + 1800000).toISOString(),
    timezone: 'Asia/Kolkata',
    capacity: 1,
  });
  const [match] = await matchSupply(f.db, actor, entry.personId, entry.personId, {
    ...requirement,
    from: new Date(start).toISOString(),
    to: new Date(start + 1800000).toISOString(),
  });
  const key = randomUUID();
  const result = await execute(match, key);
  expect(result).toMatchObject({ status: 'completed', executionId: expect.any(String) });
  return { requestId: result.executionId!, correlationId: key };
}
async function setVerifiedCategory(providerType: string) {
  await f.sql().query(
    `insert into whatsmedi_provider_activation_profiles(
       account_id,provider_id,provider_type,private_presence_path,lifecycle_state,verification_status
     ) values($1,$2,$3,$4,'pending_review','verified')
     on conflict(account_id) do update
       set provider_id=excluded.provider_id,
           provider_type=excluded.provider_type,
           lifecycle_state=excluded.lifecycle_state,
           verification_status=excluded.verification_status,
           updated_at=now()`,
    [account, provider.providerId, providerType, `/provider/${provider.providerId}`]
  );
}
async function bindProviderServicePolicy(
  canonicalServiceId: string,
  specialtyCode: string | null = null
) {
  const { data, error } = await f.db.rpc('whatsmedi_bind_provider_service_policy', {
    p_account: account,
    p_actor: reviewer.userId,
    p_provider: provider.providerId,
    p_service: service.serviceId,
    p_canonical_service_id: canonicalServiceId,
    p_specialty_code: specialtyCode,
    p_key: randomUUID(),
    p_reason: `SYNTHETIC independent review for ${canonicalServiceId}`,
  });
  if (error) throw error;
  return data as { bindingId: string; policyVersion: number };
}
let acceptedId: string, rejectedId: string;
it('matches persisted canonical supply with terms, verification and slot provenance', async () => {
  const [m] = await matches();
  expect(m).toMatchObject({
    providerId: provider.providerId,
    serviceId: service.serviceId,
    clinicId: provider.clinicId,
    slotVersion: 1,
    priceMinor: 0,
    clinicalEligibilityEstablished: false,
  });
  expect(m.matchId).toBeTruthy();
});
it('excludes a provider outside the requested service area', async () => {
  expect(
    await matchSupply(f.db, actor, entry.personId, entry.personId, {
      ...requirement,
      location: 'SYNTHETIC-OUTSIDE-SERVICE-AREA',
    })
  ).toEqual([]);
});
it('denies self-verification and account-member impersonation of provider', async () => {
  await expect(
    manage('verify', {
      verified: true,
      evidenceReference: 'fake',
      expiresAt: ends,
    })
  ).rejects.toThrow();
  await expect(
    manageSupply(f.db, reviewer, randomUUID(), 'participate', {
      providerId: provider.providerId,
      active: true,
      evidenceReference: 'fake',
    })
  ).rejects.toThrow(/ownership/i);
});
it.each(['professional_verification', 'active', 'participation_status'])(
  'excludes invalid provider %s',
  async (column) => {
    const value =
      column === 'professional_verification'
        ? 'not_verified'
        : column === 'active'
          ? false
          : 'inactive';
    const original =
      column === 'professional_verification'
        ? 'verified'
        : column === 'active'
          ? true
          : 'active';
    await f
      .sql()
      .query(`update whatsmedi_providers set ${column}=$1 where id=$2`, [
        value,
        provider.providerId,
      ]);
    try {
      expect(await matches()).toEqual([]);
    } finally {
      await f
        .sql()
        .query(`update whatsmedi_providers set ${column}=$1 where id=$2`, [
          original,
          provider.providerId,
        ]);
    }
  }
);
it('excludes inactive services and unavailable slots', async () => {
  await f
    .sql()
    .query('update whatsmedi_services set active=false where id=$1', [
      service.serviceId,
    ]);
  expect(await matches()).toEqual([]);
  await f
    .sql()
    .query('update whatsmedi_services set active=true where id=$1', [
      service.serviceId,
    ]);
  await f.sql().query("update whatsmedi_supply_slots set state='closed'");
  expect(await matches()).toEqual([]);
  await f.sql().query("update whatsmedi_supply_slots set state='open'");
});
it('denies stale availability and expired matches without a request', async () => {
  const [m] = await matches();
  await f
    .sql()
    .query('update whatsmedi_supply_slots set version=version+1 where id=$1', [
      m.slotId,
    ]);
  expect((await execute(m)).status).toBe('rejected');
  const [fresh] = await matches();
  await f
    .sql()
    .query(
      "update whatsmedi_marketplace_matches set expires_at=now()-interval '1 second' where id=$1",
      [fresh.matchId]
    );
  expect((await execute(fresh)).status).toBe('rejected');
});
it('denies revoked consent at matching and execution', async () => {
  const [m] = await matches();
  await f
    .sql()
    .query(
      "update whatsmedi_person_authorizations set status='revoked' where person_id=$1 and actor_type='patient'",
      [entry.personId]
    );
  await expect(matches()).rejects.toThrow();
  expect((await execute(m)).status).toBe('rejected');
  await f
    .sql()
    .query(
      "update whatsmedi_person_authorizations set status='active' where person_id=$1 and actor_type='patient'",
      [entry.personId]
    );
});
it('requires durable execution claim at adapter boundary', async () => {
  await expect(
    new Gate5AppointmentAdapter(f.db).create({} as never)
  ).rejects.toThrow(/claim/);
});
it('composes signed input through Next, agent, executor, match and provider request', async () => {
  const [m] = await matches(),
    messageId = randomUUID();
  const text =
    '/health supply.appointment ' +
    JSON.stringify({
      providerId: m.providerId,
      serviceId: m.serviceId,
      matchId: m.matchId,
      scheduledAt: m.startsAt,
      appointmentType: m.serviceName,
      confirmed: true,
      idempotencyKey: messageId,
    });
  await f
    .sql()
    .query(
      "insert into messages(id,conversation_id,message_id,sender_type,content_text) values($1,$2,$3,'customer',$4)",
      [randomUUID(), entry.conversationId, messageId, text]
    );
  const rawBody = JSON.stringify({
    entry: [
      {
        changes: [
          {
            value: {
              metadata: { phone_number_id: 'gate5-test-channel' },
              messages: [
                {
                  id: messageId,
                  from: '12025550193',
                  type: 'text',
                  text: { body: text },
                },
              ],
            },
          },
        ],
      },
    ],
  });
  const input = {
    rawBody,
    signature:
      'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex'),
    accountId: account,
    contactId: entry.contactId,
    conversationId: entry.conversationId,
    messageId,
    phoneNumberId: 'gate5-test-channel',
  };
  expect(
    (
      await handleSignedGate4Inbound(
        f.db,
        { ...input, signature: 'bad' },
        'gate5'
      )
    ).status
  ).toBe('rejected');
  const result = await handleSignedGate4Inbound(f.db, input, 'gate5');
  expect(result.status).toBe('completed');
  acceptedId = (result as { executionId: string }).executionId;
  expect((result as { next?: unknown }).next).toBeTruthy();
  expect(await handleSignedGate4Inbound(f.db, input, 'gate5')).toEqual(result);
  expect(await providerInbox(f.db, actor, provider.providerId)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ requestId: acceptedId, state: 'reserved' }),
    ])
  );
});
it('denies a provider decision after the provider staff role is revoked', async () => {
  await f
    .sql()
    .query("update profiles set account_role='viewer' where user_id=$1", [user]);
  try {
    await expect(
      providerDecision(f.db, actor, {
        requestId: acceptedId,
        key: randomUUID(),
        version: 1,
        state: 'rejected',
        evidence: 'SYNTHETIC revoked staff attempt',
      })
    ).rejects.toThrow(/operator|role/i);
  } finally {
    await f
      .sql()
      .query("update profiles set account_role='owner' where user_id=$1", [user]);
  }
});
it('denies a governed provider action after the provider staff role is revoked', async () => {
  const governed = await createGovernedProviderRequest(17);
  await f
    .sql()
    .query("update profiles set account_role='viewer' where user_id=$1", [user]);
  try {
    await expect(
      providerRequestAction(f.db, actor, {
        requestId: governed.requestId,
        key: randomUUID(),
        version: 1,
        action: 'ACCEPT',
        evidence: 'SYNTHETIC revoked staff governed-action attempt',
      })
    ).rejects.toThrow(/operator|role/i);
  } finally {
    await f
      .sql()
      .query("update profiles set account_role='owner' where user_id=$1", [user]);
  }
});
it('binds sensitive provider actions to independently reviewed category/service policy', async () => {
  for (const [offset, category] of [
    { providerType: 'IMAGING_CENTRE', canonicalServiceId: 'imaging_booking', specialtyCode: null },
    { providerType: 'OPTICAL_PRACTICE', canonicalServiceId: 'optical_exam_coordination', specialtyCode: null },
    { providerType: 'PHYSIOTHERAPIST', canonicalServiceId: 'rehabilitation_session', specialtyCode: null },
    { providerType: 'NURSING_PROVIDER', canonicalServiceId: 'authorised_nursing_service', specialtyCode: null },
    { providerType: 'SPECIALTY_CARE', canonicalServiceId: 'specialty_consultation', specialtyCode: 'cardiology' },
  ].entries()) {
    const { providerType, canonicalServiceId, specialtyCode } = category;
    await setVerifiedCategory(providerType);
    expect(await bindProviderServicePolicy(canonicalServiceId, specialtyCode)).toMatchObject({
      bindingId: expect.any(String),
      policyVersion: 1,
    });
    const request = await createGovernedProviderRequest(18 + offset);
    const accepted = await providerRequestAction(f.db, actor, {
      requestId: request.requestId,
      key: randomUUID(),
      version: 1,
      action: 'ACCEPT',
      evidence: `SYNTHETIC verified ${providerType} acceptance`,
      payload: {},
    });
    await expect(
      providerRequestAction(f.db, actor, {
        requestId: request.requestId,
        key: randomUUID(),
        version: (accepted as { version: number }).version,
        action: 'COMPLETE',
        evidence: `SYNTHETIC verified ${providerType} completion`,
        payload: {},
      })
    ).resolves.toMatchObject({
      requestId: request.requestId,
      state: 'completed',
      action: 'COMPLETE',
    });
  }

  await setVerifiedCategory('IMAGING_CENTRE');
  await bindProviderServicePolicy('imaging_booking');
  const imaging = await createGovernedProviderRequest(22);
  await expect(
    providerRequestAction(f.db, actor, {
      requestId: imaging.requestId,
      key: randomUUID(),
      version: 1,
      action: 'REQUEST_CLARIFICATION',
      evidence: 'SYNTHETIC verified imaging clarification',
      payload: { question: 'Please confirm the synthetic imaging slot.' },
    })
  ).resolves.toMatchObject({
    requestId: imaging.requestId,
    state: 'reserved',
    action: 'REQUEST_CLARIFICATION',
  });
  await setVerifiedCategory('PHYSIOTHERAPIST');
  const mismatchedProfile = await createGovernedProviderRequest(23);
  await expect(
    providerRequestAction(f.db, actor, {
      requestId: mismatchedProfile.requestId,
      key: randomUUID(),
      version: 1,
      action: 'REQUEST_CLARIFICATION',
      evidence: 'SYNTHETIC mismatched server profile attempt',
      payload: { question: 'Synthetic question' },
    })
  ).rejects.toThrow(/binding mismatch/i);
  await setVerifiedCategory('DOCTOR');
  const unconfiguredCategory = await createGovernedProviderRequest(24);
  await expect(
    providerRequestAction(f.db, actor, {
      requestId: unconfiguredCategory.requestId,
      key: randomUUID(),
      version: 1,
      action: 'REQUEST_CLARIFICATION',
      evidence: 'SYNTHETIC unconfigured category attempt',
      payload: { question: 'Synthetic question' },
    })
  ).rejects.toThrow(/binding mismatch/i);
  await setVerifiedCategory('IMAGING_CENTRE');
  await bindProviderServicePolicy('imaging_booking');
});
it('keeps category-policy binding independent and unavailable to browser roles', async () => {
  await setVerifiedCategory('IMAGING_CENTRE');
  await bindProviderServicePolicy('imaging_booking');
  const bindingCount = (
    await f.sql().query<{ count: number }>(
      'select count(*)::int as count from whatsmedi_provider_service_bindings where account_id=$1 and provider_id=$2',
      [account, provider.providerId]
    )
  ).rows[0].count;
  const auditCount = (
    await f.sql().query<{ count: number }>(
      "select count(*)::int as count from whatsmedi_ai_audit where account_id=$1 and action='provider.service_policy.bound'",
      [account]
    )
  ).rows[0].count;
  const selfBinding = await f.db.rpc('whatsmedi_bind_provider_service_policy', {
    p_account: account,
    p_actor: user,
    p_provider: provider.providerId,
    p_service: service.serviceId,
    p_canonical_service_id: 'imaging_booking',
    p_specialty_code: null,
    p_key: randomUUID(),
    p_reason: 'SYNTHETIC prohibited provider self-binding',
  });
  expect(selfBinding.error?.message).toMatch(/self-binding/i);
  expect(
    (
      await f.sql().query<{ count: number }>(
        'select count(*)::int as count from whatsmedi_provider_service_bindings where account_id=$1 and provider_id=$2',
        [account, provider.providerId]
      )
    ).rows[0].count
  ).toBe(bindingCount);
  expect(
    (
      await f.sql().query<{ count: number }>(
        "select count(*)::int as count from whatsmedi_ai_audit where account_id=$1 and action='provider.service_policy.bound'",
        [account]
      )
    ).rows[0].count
  ).toBe(auditCount);

  const directAction = `select public.whatsmedi_provider_category_request_action('${account}'::uuid,'${user}'::uuid,'${randomUUID()}'::uuid,'browser-direct',1,'ACCEPT','synthetic', '{}'::jsonb)`;
  const directBinding = `select public.whatsmedi_bind_provider_service_policy('${account}'::uuid,'${reviewer.userId}'::uuid,'${provider.providerId}'::uuid,'${service.serviceId}'::uuid,'imaging_booking',null,'browser-direct','synthetic reviewer evidence')`;
  for (const role of ['anon', 'authenticated']) {
    try {
      await expect(f.sql().exec(`set role ${role}; ${directAction}`)).rejects.toThrow();
      await expect(f.sql().exec(`set role ${role}; ${directBinding}`)).rejects.toThrow();
    } finally {
      await f.sql().exec('reset role');
    }
  }

  await setVerifiedCategory('SPECIALTY_CARE');
  await expect(
    bindProviderServicePolicy('specialty_consultation', 'unconfigured_specialty')
  ).rejects.toThrow(/configured category service policy/i);
  await setVerifiedCategory('IMAGING_CENTRE');
  await bindProviderServicePolicy('imaging_booking');
});
it('fails closed before category action mutations and recovers only through a fresh binding', async () => {
  await setVerifiedCategory('IMAGING_CENTRE');
  await bindProviderServicePolicy('imaging_booking');
  const governed = await createGovernedProviderRequest(25);
  const snapshot = async () =>
    (
      await f.sql().query<{
        state: string;
        version: number;
        interaction_count: number;
        event_count: number;
        command_count: number;
      }>(
        `select requests.state, requests.version,
                (select count(*)::int from whatsmedi_provider_request_interactions where request_id=requests.id) as interaction_count,
                (select count(*)::int from whatsmedi_health_events where source_reference=requests.id::text) as event_count,
                (select count(*)::int from whatsmedi_operational_commands where account_id=$1 and operation='provider.request_action' and payload->>'requestId'=requests.id::text) as command_count
           from whatsmedi_provider_requests requests
          where requests.id=$2`,
        [account, governed.requestId]
      )
    ).rows[0];
  const before = await snapshot();
  const action = () =>
    providerRequestAction(f.db, actor, {
      requestId: governed.requestId,
      key: randomUUID(),
      version: 1,
      action: 'REQUEST_CLARIFICATION',
      evidence: 'SYNTHETIC category boundary denial',
      payload: { question: 'Synthetic question' },
    });

  await f.sql().query(
    "update whatsmedi_provider_activation_profiles set verification_status='suspended' where account_id=$1 and provider_id=$2",
    [account, provider.providerId]
  );
  try {
    await expect(action()).rejects.toThrow(/verified active provider/i);
    expect(await snapshot()).toEqual(before);
  } finally {
    await f.sql().query(
      "update whatsmedi_provider_activation_profiles set verification_status='verified' where account_id=$1 and provider_id=$2",
      [account, provider.providerId]
    );
  }

  await f.sql().query(
    `update whatsmedi_provider_service_bindings
        set status='revoked', revoked_by=$1, revoked_at=now(), revoked_reason='SYNTHETIC category binding revocation'
      where account_id=$2 and provider_id=$3 and service_id=$4 and status='active'`,
    [reviewer.userId, account, provider.providerId, service.serviceId]
  );
  try {
    await expect(action()).rejects.toThrow(/active category service binding/i);
    expect(await snapshot()).toEqual(before);
  } finally {
    await bindProviderServicePolicy('imaging_booking');
  }

  await expect(
    providerRequestAction(f.db, foreign, {
      requestId: governed.requestId,
      key: randomUUID(),
      version: 1,
      action: 'REQUEST_CLARIFICATION',
      evidence: 'SYNTHETIC foreign category action',
      payload: { question: 'Synthetic question' },
    })
  ).rejects.toThrow(/outside account/i);
  expect(await snapshot()).toEqual(before);

  await f.sql().query(
    `insert into whatsmedi_provider_category_service_policies(
       provider_type, canonical_service_id, specialty_code, policy_version, allowed_actions, consent_purpose
     )
     select provider_type, canonical_service_id, specialty_code, policy_version + 1, allowed_actions, consent_purpose
       from whatsmedi_provider_category_service_policies
      where provider_type='IMAGING_CENTRE' and canonical_service_id='imaging_booking'
        and specialty_code is null and policy_version=1`
  );
  await expect(action()).rejects.toThrow(/stale provider category policy binding/i);
  expect(await snapshot()).toEqual(before);
  await expect(bindProviderServicePolicy('imaging_booking')).resolves.toMatchObject({
    policyVersion: 2,
  });
  await expect(action()).resolves.toMatchObject({
    requestId: governed.requestId,
    state: 'reserved',
    version: 2,
    action: 'REQUEST_CLARIFICATION',
  });
});
it('reconciles a lost finalization response after restart without duplicating the provider request', async () => {
  const start = Date.now() + 4 * 86400000;
  await manage('slot', {
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + 1800000).toISOString(),
    timezone: 'Asia/Kolkata',
    capacity: 1,
  });
  const request = {
    ...requirement,
    from: new Date(start).toISOString(),
    to: new Date(start + 1800000).toISOString(),
  };
  const [match] = await matchSupply(f.db, actor, entry.personId, entry.personId, request);
  const key = randomUUID();
  f.setGate5ProviderResponseLoss(true);
  try {
    await expect(execute(match, key)).rejects.toThrow(/reconciliation/);
  } finally {
    f.setGate5ProviderResponseLoss(false);
  }
  const execution = (
    await f
      .sql()
      .query<{ id: string; status: string }>(
        'select id,status from whatsmedi_action_executions where account_id=$1 and idempotency_key=$2',
        [account, key]
      )
  ).rows[0];
  expect(execution.status).toBe('executing');
  expect(
    (
      await f
        .sql()
        .query('select id from whatsmedi_provider_requests where id=$1', [
          execution.id,
        ])
    ).rows
  ).toHaveLength(1);
  // An unfinished action is not shown to the provider as a usable request.
  expect(await providerInbox(f.db, actor, provider.providerId)).not.toEqual(
    expect.arrayContaining([expect.objectContaining({ requestId: execution.id })])
  );

  await f.reopen();
  actor = await authorizeAccountAccess(f.db, {
    userId: user,
    requestedAccountId: account,
  });
  const recovered = await execute(match, key);
  expect(recovered).toMatchObject({
    status: 'completed',
    executionId: execution.id,
  });
  expect(
    (
      await f
        .sql()
        .query('select status from whatsmedi_action_executions where id=$1', [
          execution.id,
        ])
    ).rows
  ).toEqual([{ status: 'completed' }]);
  const inbox = await providerInbox(f.db, actor, provider.providerId);
  expect(inbox.filter((item) => item.requestId === execution.id)).toHaveLength(1);
  expect(
    (
      await f
        .sql()
        .query(
          'select id from whatsmedi_provider_requests where id=$1 and provider_account_id=$2',
          [execution.id, other]
        )
    ).rows
  ).toEqual([]);
  await expect(providerInbox(f.db, foreign, provider.providerId)).rejects.toThrow(
    /outside account|ownership/i
  );
});
it('fails a provider write before commit and replays the truthful failed result after restart', async () => {
  const start = Date.now() + 5 * 86400000;
  await manage('slot', {
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + 1800000).toISOString(),
    timezone: 'Asia/Kolkata',
    capacity: 1,
  });
  const request = {
    ...requirement,
    from: new Date(start).toISOString(),
    to: new Date(start + 1800000).toISOString(),
  };
  const [match] = await matchSupply(f.db, actor, entry.personId, entry.personId, request);
  const key = randomUUID();
  await f
    .sql()
    .exec(
      "create function gate5_provider_write_fault() returns trigger language plpgsql as $$ begin raise exception 'Synthetic provider write failure'; end $$; create trigger gate5_provider_write_fault before insert on whatsmedi_provider_requests for each row execute function gate5_provider_write_fault();"
    );
  let failed: { status: string; executionId?: string };
  try {
    failed = await execute(match, key);
  } finally {
    await f
      .sql()
      .exec(
        'drop trigger gate5_provider_write_fault on whatsmedi_provider_requests; drop function gate5_provider_write_fault();'
      );
  }
  expect(failed.status).toBe('failed');
  expect(
    (
      await f
        .sql()
        .query('select id from whatsmedi_provider_requests where id=$1', [
          failed.executionId,
        ])
    ).rows
  ).toEqual([]);
  expect(
    (
      await f
        .sql()
        .query('select id from whatsmedi_appointments where id=$1', [
          failed.executionId,
        ])
    ).rows
  ).toEqual([]);

  await f.reopen();
  actor = await authorizeAccountAccess(f.db, {
    userId: user,
    requestedAccountId: account,
  });
  expect(await execute(match, key)).toMatchObject({
    status: 'failed',
    executionId: failed.executionId,
  });
  expect(
    (
      await f
        .sql()
        .query(
          'select id from whatsmedi_provider_requests where provider_account_id=$1',
          [other]
        )
    ).rows
  ).toEqual([]);
});
it('recovers a post-commit status-projection failure from the single durable request', async () => {
  const start = Date.now() + 6 * 86400000;
  await manage('slot', {
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + 1800000).toISOString(),
    timezone: 'Asia/Kolkata',
    capacity: 1,
  });
  const request = {
    ...requirement,
    from: new Date(start).toISOString(),
    to: new Date(start + 1800000).toISOString(),
  };
  const [match] = await matchSupply(f.db, actor, entry.personId, entry.personId, request);
  const key = randomUUID();
  await f
    .sql()
    .exec(
      "create function gate5_projection_fault() returns trigger language plpgsql as $$ begin if new.event_type='provider_request_created' then raise exception 'Synthetic status projection failure'; end if; return new; end $$; create trigger gate5_projection_fault before insert on whatsmedi_health_events for each row execute function gate5_projection_fault();"
    );
  try {
    await expect(execute(match, key)).rejects.toThrow(/reconciliation/);
  } finally {
    await f
      .sql()
      .exec(
        'drop trigger gate5_projection_fault on whatsmedi_health_events; drop function gate5_projection_fault();'
      );
  }
  const execution = (
    await f
      .sql()
      .query<{ id: string; status: string }>(
        'select id,status from whatsmedi_action_executions where account_id=$1 and idempotency_key=$2',
        [account, key]
      )
  ).rows[0];
  expect(execution.status).toBe('executing');
  expect(
    (
      await f
        .sql()
        .query('select id from whatsmedi_provider_requests where id=$1', [
          execution.id,
        ])
    ).rows
  ).toHaveLength(1);

  await f.reopen();
  actor = await authorizeAccountAccess(f.db, {
    userId: user,
    requestedAccountId: account,
  });
  expect(await execute(match, key)).toMatchObject({
    status: 'completed',
    executionId: execution.id,
  });
  expect(
    (await providerInbox(f.db, actor, provider.providerId)).filter(
      (item) => item.requestId === execution.id
    )
  ).toHaveLength(1);
});
it('capacity cannot be oversold and downstream failure does not create success rows', async () => {
  // Create second match against the same persisted slot to exercise locked execution, not matching filters.
  const rows = await f
    .sql()
    .query<{ id: string }>(
      "insert into whatsmedi_marketplace_matches(account_id,person_id,offering_id,slot_id,slot_version,offering_version,provenance,expires_at,correlation_id) select account_id,person_id,offering_id,slot_id,slot_version,offering_version,provenance,now()+interval '5 minutes','contention' from whatsmedi_marketplace_matches order by created_at desc limit 1 returning id"
    );
  const { data } = await f.db.rpc('whatsmedi_gate5_context', {
    p_account: account,
    p_person: entry.personId,
    p_match: rows.rows[0].id,
  });
  const result = await execute(data);
  expect(result.status).toBe('failed');
  expect(
    (
      await f
        .sql()
        .query('select id from whatsmedi_provider_requests where id=$1', [
          result.executionId,
        ])
    ).rows
  ).toHaveLength(0);
  expect(
    (
      await f
        .sql()
        .query('select id from whatsmedi_appointments where id=$1', [
          result.executionId,
        ])
    ).rows
  ).toHaveLength(0);
  expect(await matches()).toEqual([]);
});
it('wrong provider, wrong account and stale decisions denied', async () => {
  await expect(
    providerDecision(f.db, reviewer, {
      requestId: acceptedId,
      key: randomUUID(),
      version: 1,
      state: 'accepted',
      evidence: 'fake',
    })
  ).rejects.toThrow(/ownership/);
  const bad = await f.db.rpc('whatsmedi_provider_decide', {
    p_account: other,
    p_actor: user,
    p_request: acceptedId,
    p_key: randomUUID(),
    p_version: 1,
    p_state: 'accepted',
    p_evidence: 'fake',
  });
  expect(bad.error).toBeTruthy();
  await expect(
    providerDecision(f.db, actor, {
      requestId: acceptedId,
      key: randomUUID(),
      version: 5,
      state: 'accepted',
      evidence: 'fake',
    })
  ).rejects.toThrow(/Stale/);
});
it('provider accepts idempotently; fresh Health Orbit yields Next without changing original execution', async () => {
  const before = (
    await f
      .sql()
      .query('select result from whatsmedi_action_executions where id=$1', [
        acceptedId,
      ])
  ).rows[0];
  const command = {
    requestId: acceptedId,
    key: randomUUID(),
    version: 1,
    state: 'accepted' as const,
    evidence: 'SYNTHETIC provider decision',
  };
  const result = (await providerDecision(f.db, actor, command)) as {
    requestId: string;
    state: string;
    eventId: string;
    actorId: string;
  };
  expect(await providerDecision(f.db, actor, command)).toEqual(result);
  expect(result).toMatchObject({
    requestId: acceptedId,
    state: 'accepted',
    eventId: expect.any(String),
    actorId: user,
  });
  const audit = await f
    .sql()
    .query<{
      account_id: string;
      person_id: string;
      event_type: string;
      source_reference: string;
      metadata: Record<string, unknown>;
    }>(
      'select account_id,person_id,event_type,source_reference,metadata from whatsmedi_health_events where id=$1',
      [result.eventId]
    );
  expect(audit.rows).toEqual([
    expect.objectContaining({
      account_id: account,
      person_id: entry.personId,
      event_type: 'provider_operational_state',
      source_reference: acceptedId,
      metadata: expect.objectContaining({
        requestId: acceptedId,
        providerId: provider.providerId,
        providerActor: user,
        providerState: 'accepted',
      }),
    }),
  ]);
  const commandRecord = await f
    .sql()
    .query<{ operation: string; actor_id: string; result: Record<string, unknown> }>(
      'select operation,actor_id,result from whatsmedi_operational_commands where account_id=$1 and command_key=$2',
      [account, command.key]
    );
  expect(commandRecord.rows).toEqual([
    expect.objectContaining({
      operation: 'provider.decide',
      actor_id: user,
      result: expect.objectContaining({ requestId: acceptedId, state: 'accepted' }),
    }),
  ]);
  await f.reopen();
  actor = await authorizeAccountAccess(f.db, {
    userId: user,
    requestedAccountId: account,
  });
  const loop = await readGate5NextLoop(f.db, actor, entry.personId, acceptedId);
  expect(loop.next).toMatchObject({
    decision: 'prepare_for_appointment',
    providerState: 'accepted',
    automaticExecution: false,
    fulfilmentIndependentlyVerified: false,
  });
  expect(
    (
      await f
        .sql()
        .query('select result from whatsmedi_action_executions where id=$1', [
          acceptedId,
        ])
    ).rows[0]
  ).toEqual(before);
});
it('completion needs evidence, records distinct state and does not certify genuine fulfilment', async () => {
  await expect(
    providerDecision(f.db, actor, {
      requestId: acceptedId,
      key: randomUUID(),
      version: 2,
      state: 'completed',
      evidence: '',
    })
  ).rejects.toThrow(/evidence/);
  await providerDecision(f.db, actor, {
    requestId: acceptedId,
    key: randomUUID(),
    version: 2,
    state: 'completed',
    evidence: 'SYNTHETIC completion report',
  });
  expect(
    (await readGate5NextLoop(f.db, actor, entry.personId, acceptedId)).next
  ).toMatchObject({
    decision: 'review_provider_report',
    fulfilmentIndependentlyVerified: false,
  });
});
it('rejection releases capacity and reconstructs a non-success Next proposal', async () => {
  const second = Date.now() + 2 * 86400000;
  await manage('slot', {
    startsAt: new Date(second).toISOString(),
    endsAt: new Date(second + 1800000).toISOString(),
    timezone: 'Asia/Kolkata',
    capacity: 1,
  });
  const req = {
    ...requirement,
    from: new Date(second).toISOString(),
    to: new Date(second + 1800000).toISOString(),
  };
  const [m] = await matchSupply(f.db, actor, entry.personId, entry.personId, req);
  const created = await execute(m);
  expect(created.status).toBe('completed');
  rejectedId = created.executionId!;
  await providerDecision(f.db, actor, {
    requestId: rejectedId,
    key: randomUUID(),
    version: 1,
    state: 'rejected',
    evidence: 'SYNTHETIC unavailable provider',
  });
  expect(
    (await readGate5NextLoop(f.db, actor, entry.personId, rejectedId)).next
      .decision
  ).toBe('seek_alternative_supply');
  expect(await matchSupply(f.db, actor, entry.personId, entry.personId, req)).toHaveLength(1);
  await expect(
    providerDecision(f.db, actor, {
      requestId: rejectedId,
      key: randomUUID(),
      version: 2,
      state: 'accepted',
      evidence: 'invalid',
    })
  ).rejects.toThrow(/transition/);
});
it('denies unauthenticated RPC, direct provider-event forgery and event rewriting', async () => {
  await expect(
    f
      .sql()
      .exec(
        `set role authenticated; select whatsmedi_provider_inbox('${account}','${user}','${provider.providerId}');`
      )
  ).rejects.toThrow();
  await f.sql().exec('reset role');
  await expect(
    f
      .sql()
      .exec(
        `set role authenticated; insert into whatsmedi_health_events(account_id,person_id,event_type,title,metadata) values('${account}','${entry.personId}','provider_operational_state','forged','{"gate":"5"}');`
      )
  ).rejects.toThrow();
  await f.sql().exec('reset role');
  await expect(
    f
      .sql()
      .query(
        "update whatsmedi_health_events set title='forged' where metadata->>'gate'='5'"
      )
  ).rejects.toThrow(/immutable/);
});
it('competing asynchronous governed requests allocate one capacity unit; cancellation releases it', async () => {
  const start = Date.now() + 8 * 86400000;
  await manage('slot', {
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + 1800000).toISOString(),
    timezone: 'UTC',
    capacity: 1,
  });
  const req = {
    ...requirement,
    from: new Date(start).toISOString(),
    to: new Date(start + 1800000).toISOString(),
  };
  const [a] = await matchSupply(f.db, actor, entry.personId, entry.personId, req),
    [b] = await matchSupply(f.db, actor, entry.personId, entry.personId, req);
  const results = await Promise.all([execute(a), execute(b)]);
  expect(results.map((r) => r.status).sort()).toEqual(['completed', 'failed']);
  const id = results.find((r) => r.status === 'completed')!.executionId!;
  await providerDecision(f.db, actor, {
    requestId: id,
    key: randomUUID(),
    version: 1,
    state: 'cancelled',
    evidence: 'SYNTHETIC cancellation',
  });
  expect(await matchSupply(f.db, actor, entry.personId, entry.personId, req)).toHaveLength(1);
});
it('expired reservations cannot be accepted and no longer consume capacity', async () => {
  const start = Date.now() + 3 * 86400000;
  await manage('slot', {
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + 1800000).toISOString(),
    timezone: 'UTC',
    capacity: 1,
  });
  const req = {
    ...requirement,
    from: new Date(start).toISOString(),
    to: new Date(start + 1800000).toISOString(),
  };
  const [m] = await matchSupply(f.db, actor, entry.personId, entry.personId, req);
  const r = await execute(m);
  await f
    .sql()
    .query(
      "update whatsmedi_provider_requests set reservation_expires_at=now()-interval '1 second' where id=$1",
      [r.executionId]
    );
  await expect(
    providerDecision(f.db, actor, {
      requestId: r.executionId!,
      key: randomUUID(),
      version: 1,
      state: 'accepted',
      evidence: 'late',
    })
  ).rejects.toThrow(/expired/);
  await expect(
    providerRequestAction(f.db, actor, {
      requestId: r.executionId!,
      key: randomUUID(),
      version: 1,
      action: 'REQUEST_CLARIFICATION',
      evidence: 'SYNTHETIC expired clarification attempt',
      payload: { question: 'Synthetic question' },
    })
  ).rejects.toThrow(/expired/);
  expect(await matchSupply(f.db, actor, entry.personId, entry.personId, req)).toHaveLength(1);
});
it('cross-account supply grants request-only access to the assigned provider', async () => {
  const remoteUser = randomUUID(),
    remoteReviewer = randomUUID();
  await f
    .sql()
    .query(
      "insert into auth.users values($1,'12025550194',now()),($2,'12025550195',now())",
      [remoteUser, remoteReviewer]
    );
  await f
    .sql()
    .query("insert into profiles values($1,$2,'owner'),($3,$2,'admin')", [
      remoteUser,
      other,
      remoteReviewer,
    ]);
  await f
    .sql()
    .query('update profiles set account_id=$1 where user_id=$2', [
      other,
      remoteReviewer,
    ]);
  await f
    .sql()
    .query('update accounts set owner_user_id=$1 where id=$2', [
      remoteUser,
      other,
    ]);
  const remote = await authorizeAccountAccess(f.db, {
    userId: remoteUser,
    requestedAccountId: other,
  });
  const review = await authorizeAccountAccess(f.db, {
    userId: remoteReviewer,
    requestedAccountId: other,
  });
  const p = await operate(f.db, remote, randomUUID(), 'provision', {
    displayName: 'SYNTHETIC remote provider',
    organisationName: 'SYNTHETIC remote',
    clinicName: 'SYNTHETIC remote',
  });
  const s = await operate(f.db, remote, randomUUID(), 'service', {
    providerId: p.providerId,
    clinicId: p.clinicId,
    name: 'SYNTHETIC remote consultation',
  });
  const base = { providerId: p.providerId, serviceId: s.serviceId };
  await manageSupply(f.db, remote, randomUUID(), 'participate', {
    ...base,
    active: true,
    evidenceReference: 'SYNTHETIC',
  });
  await manageSupply(f.db, review, randomUUID(), 'verify', {
    ...base,
    verified: true,
    evidenceReference: 'SYNTHETIC',
    expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
  });
  await manageSupply(f.db, remote, randomUUID(), 'capability', {
    ...base,
    capability: 'consultation',
    location: 'REMOTE-TEST',
    deliveryMode: 'remote',
    durationMinutes: 30,
  });
  await manageSupply(f.db, remote, randomUUID(), 'offering', {
    ...base,
    terms: 'SYNTHETIC',
    priceMinor: 0,
    currency: 'INR',
  });
  await manageSupply(f.db, remote, randomUUID(), 'slot', {
    ...base,
    startsAt: starts,
    endsAt: ends,
    timezone: 'UTC',
    capacity: 1,
  });
  const [m] = await matchSupply(f.db, actor, entry.personId, entry.personId, {
    ...requirement,
    location: 'REMOTE-TEST',
    deliveryMode: 'remote',
  });
  const r = await execute(m);
  expect(r.status).toBe('completed');
  await expect(providerInbox(f.db, actor, p.providerId)).rejects.toThrow();
  expect(await providerInbox(f.db, remote, p.providerId)).toEqual([
    expect.objectContaining({ requestId: r.executionId }),
  ]);
  await expect(
    authorizeAccountAccess(f.db, {
      userId: remoteUser,
      requestedAccountId: account,
    })
  ).rejects.toThrow();
  await providerDecision(f.db, remote, {
    requestId: r.executionId!,
    key: randomUUID(),
    version: 1,
    state: 'accepted',
    evidence: 'SYNTHETIC remote acceptance',
  });
  expect(
    (await readGate5NextLoop(f.db, actor, entry.personId, r.executionId!)).next
      .providerState
  ).toBe('accepted');
});

it('persists one authorized provider clarification, binds one seeker reply, and exposes neither interaction across providers or tenants', async () => {
  const { requestId, correlationId } = await createGovernedProviderRequest(12);
  const command = {
    requestId,
    key: randomUUID(),
    version: 1,
    action: 'REQUEST_CLARIFICATION' as const,
    evidence: 'SYNTHETIC provider clarification evidence',
    payload: { question: 'Please confirm the synthetic appointment slot.' },
  };
  const result = (await providerRequestAction(f.db, actor, command)) as {
    requestId: string;
    state: string;
    version: number;
    eventId: string;
    clarificationId: string;
  };
  expect(await providerRequestAction(f.db, actor, command)).toEqual(result);
  expect(result).toMatchObject({ requestId, state: 'reserved', version: 2 });
  expect(result.clarificationId).toEqual(expect.any(String));
  expect(
    (
      await f.sql().query<{ metadata: string }>(
        "select state,question,reply from whatsmedi_provider_request_interactions where id=$1",
        [result.clarificationId]
      )
    ).rows
  ).toEqual([
    {
      state: 'awaiting_seeker_reply',
      question: 'Please confirm the synthetic appointment slot.',
      reply: null,
    },
  ]);
  expect(
    (
      await f.sql().query<{ metadata: string }>(
        "select metadata::text as metadata from whatsmedi_health_events where id=$1",
        [result.eventId]
      )
    ).rows[0].metadata
  ).not.toContain('Please confirm the synthetic appointment slot.');
  await expect(
    providerRequestAction(f.db, reviewer, {
      ...command,
      key: randomUUID(),
    })
  ).rejects.toThrow(/ownership/i);
  await expect(
    providerRequestAction(f.db, actor, {
      ...command,
      key: randomUUID(),
    })
  ).rejects.toThrow(/stale/i);
  await expect(
    providerRequestAction(f.db, actor, {
      ...command,
      key: randomUUID(),
      version: 2,
    })
  ).rejects.toThrow(/outstanding provider clarification/i);
  const foreignAction = await f.db.rpc('whatsmedi_provider_request_action', {
    p_account: other,
    p_actor: user,
    p_request: requestId,
    p_key: randomUUID(),
    p_version: 2,
    p_action: 'REQUEST_CLARIFICATION',
    p_evidence: 'SYNTHETIC foreign attempt',
    p_payload: { question: 'Synthetic' },
  });
  expect(foreignAction.error).toBeTruthy();

  const conversationId = randomUUID();
  await f.sql().query(
    "insert into profiles(user_id,account_id,account_role) values($1,$2,'agent') on conflict (user_id) do nothing",
    [entry.personId, account]
  );
  await f.sql().query(
    'insert into conversations(id,account_id,user_id,contact_id) values($1,$2,$3,$4)',
    [conversationId, account, entry.personId, entry.contactId]
  );
  await f.sql().query(
    "insert into messages(conversation_id,sender_type,message_id,content_text,status) values($1,'customer',$2,'SYNTHETIC initial request','received')",
    [conversationId, correlationId]
  );
  await f.reopen();
  actor = await authorizeAccountAccess(f.db, { userId: user, requestedAccountId: account });
  const seeker = await authorizeAccountAccess(f.db, {
    userId: entry.personId,
    requestedAccountId: account,
    minimumRole: 'agent',
  });
  const reply = await seekerClarificationReply(f.db, seeker, {
    requestId,
    key: randomUUID(),
    version: 2,
    clarificationId: result.clarificationId,
    reply: 'The synthetic appointment slot is confirmed.',
  });
  expect(reply).toMatchObject({ requestId, state: 'reserved', version: 3 });
  const inbox = await providerInbox(f.db, actor, provider.providerId);
  expect(inbox).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        requestId,
        clarification: expect.objectContaining({
          interactionId: result.clarificationId,
          status: 'seeker_replied',
          reply: 'The synthetic appointment slot is confirmed.',
        }),
      }),
    ])
  );
  await expect(providerInbox(f.db, foreign, provider.providerId)).rejects.toThrow(/outside account|ownership/i);
  await expect(
    seekerClarificationReply(f.db, foreign, {
      requestId,
      key: randomUUID(),
      version: 3,
      clarificationId: result.clarificationId,
      reply: 'foreign tenant reply',
    })
  ).rejects.toThrow(/outside account/i);
});

it('keeps provider status updates and completion versioned, idempotent, and terminal-state fail-closed', async () => {
  const failed = await createGovernedProviderRequest(13);
  const update = {
    requestId: failed.requestId,
    key: randomUUID(),
    version: 1,
    action: 'UPDATE_STATUS' as const,
    evidence: 'SYNTHETIC provider failed-status evidence',
    payload: { status: 'failed' },
  };
  const failedResult = await providerRequestAction(f.db, actor, update);
  expect(await providerRequestAction(f.db, actor, update)).toEqual(failedResult);
  expect(failedResult).toMatchObject({ state: 'failed', version: 2, action: 'UPDATE_STATUS' });
  await expect(
    providerRequestAction(f.db, actor, {
      requestId: failed.requestId,
      key: randomUUID(),
      version: 2,
      action: 'ACCEPT',
      evidence: 'SYNTHETIC illegal reopening attempt',
      payload: {},
    })
  ).rejects.toThrow(/transition/i);

  const completed = await createGovernedProviderRequest(14);
  await providerRequestAction(f.db, actor, {
    requestId: completed.requestId,
    key: randomUUID(),
    version: 1,
    action: 'ACCEPT',
    evidence: 'SYNTHETIC provider acceptance evidence',
    payload: {},
  });
  const completion = {
    requestId: completed.requestId,
    key: randomUUID(),
    version: 2,
    action: 'COMPLETE' as const,
    evidence: 'SYNTHETIC completion evidence only',
    payload: {},
  };
  const completionResult = await providerRequestAction(f.db, actor, completion);
  expect(await providerRequestAction(f.db, actor, completion)).toEqual(completionResult);
  expect(completionResult).toMatchObject({ state: 'completed', version: 3, action: 'COMPLETE' });
  expect(
    (
      await f.sql().query(
        "select metadata->>'providerAction' as action,metadata->>'fulfilmentIndependentlyVerified' as independently_verified from whatsmedi_health_events where source_reference=$1 order by occurred_at desc limit 1",
        [completed.requestId]
      )
    ).rows
  ).toEqual([{ action: 'COMPLETE', independently_verified: 'false' }]);
  await expect(
    providerRequestAction(f.db, actor, {
      requestId: completed.requestId,
      key: randomUUID(),
      version: 3,
      action: 'UPDATE_STATUS',
      evidence: 'SYNTHETIC terminal reopen attempt',
      payload: { status: 'failed' },
    })
  ).rejects.toThrow(/transition/i);
});

it('blocks a provider action after booking consent is revoked before it can create an interaction', async () => {
  const governed = await createGovernedProviderRequest(15);
  await f.sql().query(
    "update whatsmedi_person_authorizations set status='revoked' where account_id=$1 and person_id=$2 and purpose='appointment_booking'",
    [account, entry.personId]
  );
  try {
    await expect(
      providerRequestAction(f.db, actor, {
        requestId: governed.requestId,
        key: randomUUID(),
        version: 1,
        action: 'REQUEST_CLARIFICATION',
        evidence: 'SYNTHETIC revoked-consent attempt',
        payload: { question: 'Synthetic question' },
      })
    ).rejects.toThrow(/authorization|consent/i);
    expect(
      (
        await f.sql().query(
          'select id from whatsmedi_provider_request_interactions where request_id=$1',
          [governed.requestId]
        )
      ).rows
    ).toEqual([]);
  } finally {
    await f.sql().query(
      "update whatsmedi_person_authorizations set status='active' where account_id=$1 and person_id=$2 and purpose='appointment_booking'",
      [account, entry.personId]
    );
  }
});

it('atomically admits one immutable provider response and revalidates its current request version and self-consent for engagement', async () => {
  const governed = await createGovernedProviderRequest(26);
  const command = {
    requestId: governed.requestId,
    key: randomUUID(),
    version: 1,
    action: 'REJECT' as const,
    evidence: 'SYNTHETIC provider response admission evidence',
    payload: {},
  };
  const response = (await providerRequestAction(f.db, actor, command)) as {
    requestId: string;
    state: string;
    version: number;
    eventId: string;
    correlationId: string;
  };
  expect(response).toMatchObject({
    requestId: governed.requestId,
    state: 'rejected',
    version: 2,
    correlationId: governed.correlationId,
  });
  expect(await providerRequestAction(f.db, actor, command)).toEqual(response);

  const admissions = await f.sql().query<{
    id: string;
    account_id: string;
    person_id: string;
    request_id: string;
    provider_account_id: string;
    provider_id: string;
    provider_actor_id: string;
    request_version: number;
    provider_action: string;
    provider_state: string;
    event_id: string;
    command_key: string;
    correlation_id: string;
  }>(
    `select id,account_id,person_id,request_id,provider_account_id,provider_id,
            provider_actor_id,request_version,provider_action,provider_state,
            event_id,command_key,correlation_id
       from public.whatsmedi_provider_response_admissions
      where request_id=$1`,
    [governed.requestId]
  );
  expect(admissions.rows).toEqual([
    expect.objectContaining({
      account_id: account,
      person_id: entry.personId,
      request_id: governed.requestId,
      provider_account_id: account,
      provider_id: provider.providerId,
      provider_actor_id: user,
      request_version: 2,
      provider_action: 'REJECT',
      provider_state: 'rejected',
      event_id: response.eventId,
      command_key: command.key,
      correlation_id: governed.correlationId,
    }),
  ]);
  const admission = admissions.rows[0];
  const protection = await f.sql().query<{
    rls: boolean;
    anon_select: boolean;
    authenticated_select: boolean;
    service_select: boolean;
    service_insert: boolean;
    public_trigger_execute: boolean;
    service_trigger_execute: boolean;
  }>(
    `select
       (select relrowsecurity from pg_class where oid='public.whatsmedi_provider_response_admissions'::regclass) rls,
       has_table_privilege('anon','public.whatsmedi_provider_response_admissions','select') anon_select,
       has_table_privilege('authenticated','public.whatsmedi_provider_response_admissions','select') authenticated_select,
       has_table_privilege('service_role','public.whatsmedi_provider_response_admissions','select') service_select,
       has_table_privilege('service_role','public.whatsmedi_provider_response_admissions','insert') service_insert,
       has_function_privilege('public','public.whatsmedi_admit_provider_response_from_command()','execute') public_trigger_execute,
       has_function_privilege('service_role','public.whatsmedi_admit_provider_response_from_command()','execute') service_trigger_execute`
  );
  expect(protection.rows).toEqual([
    {
      rls: true,
      anon_select: false,
      authenticated_select: false,
      service_select: true,
      service_insert: false,
      public_trigger_execute: false,
      service_trigger_execute: false,
    },
  ]);
  await expect(
    f.sql().query(
      "update public.whatsmedi_provider_response_admissions set correlation_id='tampered' where id=$1",
      [admission.id]
    )
  ).rejects.toThrow(/immutable/i);
  await expect(
    f.sql().query(
      'delete from public.whatsmedi_provider_response_admissions where id=$1',
      [admission.id]
    )
  ).rejects.toThrow(/immutable/i);

  // Wrong-provider and stale/terminal attempts never create a second source.
  await expect(
    providerRequestAction(f.db, foreign, {
      ...command,
      key: randomUUID(),
      version: 2,
    })
  ).rejects.toThrow(/outside account|ownership/i);
  await expect(
    providerRequestAction(f.db, actor, {
      ...command,
      key: randomUUID(),
      action: 'ACCEPT',
      version: 1,
    })
  ).rejects.toThrow(/stale/i);
  await expect(
    providerRequestAction(f.db, actor, {
      ...command,
      key: randomUUID(),
      action: 'ACCEPT',
      version: 2,
    })
  ).rejects.toThrow(/transition/i);
  expect(
    (
      await f.sql().query<{ count: number }>(
        'select count(*)::int as count from public.whatsmedi_provider_response_admissions where request_id=$1',
        [governed.requestId]
      )
    ).rows[0].count
  ).toBe(1);

  const engagement = new HealthEngagementService(
    new SupabaseHealthEngagementRepository(f.db)
  );
  const seekerPersonId = entry.personId as PersonId;
  const candidate = await engagement.materialize(actor, {
    personId: seekerPersonId,
    commandKey: `provider-response-engagement-${randomUUID()}`,
    kind: 'PROVIDER_RESPONSE',
    sourceType: 'provider_response',
    sourceId: admission.id,
  });
  expect(candidate).toMatchObject({
    kind: 'PROVIDER_RESPONSE',
    sourceType: 'provider_response',
    sourceId: admission.id,
    consentPurpose: 'appointment_booking',
    priority: 85,
    deliveryStatus: 'delivery_pending',
  });

  // A restart keeps the response trace but never turns it into standing
  // authority: cross-tenant callers and revoked consent remain denied.
  await f.reopen();
  actor = await authorizeAccountAccess(f.db, {
    userId: user,
    requestedAccountId: account,
  });
  foreign = await authorizeAccountAccess(f.db, {
    userId: foreign.userId,
    requestedAccountId: other,
  });
  const afterRestart = new HealthEngagementService(
    new SupabaseHealthEngagementRepository(f.db)
  );
  expect(await afterRestart.read(actor, seekerPersonId)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        candidateId: candidate.candidateId,
        kind: 'PROVIDER_RESPONSE',
        sourceId: admission.id,
      }),
    ])
  );
  await expect(
    afterRestart.materialize(foreign, {
      personId: seekerPersonId,
      commandKey: `provider-response-foreign-${randomUUID()}`,
      kind: 'PROVIDER_RESPONSE',
      sourceType: 'provider_response',
      sourceId: admission.id,
    })
  ).rejects.toMatchObject({ code: '42501' });
  expect(
    (
      await f.sql().query<{ count: number }>(
        'select count(*)::int as count from public.whatsmedi_health_engagement_candidates where account_id=$1',
        [other]
      )
    ).rows[0].count
  ).toBe(0);

  await f.sql().query(
    `update public.whatsmedi_person_authorizations
        set status='revoked'
      where account_id=$1 and person_id=$2 and actor_type='patient'
        and actor_id=$3 and purpose='appointment_booking'`,
    [account, entry.personId, entry.personId]
  );
  await expect(
    afterRestart.materialize(actor, {
      personId: seekerPersonId,
      commandKey: `provider-response-revoked-${randomUUID()}`,
      kind: 'PROVIDER_RESPONSE',
      sourceType: 'provider_response',
      sourceId: admission.id,
    })
  ).rejects.toMatchObject({ code: '42501' });
  expect(
    (await afterRestart.read(actor, seekerPersonId)).find(
      (row) => row.candidateId === candidate.candidateId
    )
  ).toBeUndefined();
  await f.sql().query(
    `update public.whatsmedi_person_authorizations
        set status='active'
      where account_id=$1 and person_id=$2 and actor_type='patient'
        and actor_id=$3 and purpose='appointment_booking'`,
    [account, entry.personId, entry.personId]
  );

  // The snapshot checks the live request version/state as well as the
  // immutable admission. A later version hides this now-stale response.
  await f.sql().query(
    'update public.whatsmedi_provider_requests set version=version+1 where id=$1',
    [governed.requestId]
  );
  expect(
    (await afterRestart.read(actor, seekerPersonId)).find(
      (row) => row.candidateId === candidate.candidateId
    )
  ).toBeUndefined();

  // The projection cannot be populated by a generic command write: malformed
  // provider-response command provenance fails atomically with no new row.
  await expect(
    f.sql().query(
      `insert into public.whatsmedi_operational_commands(
         account_id,command_key,actor_id,operation,payload,result
       ) values(
         $1,$2,$3,'provider.request_action',
         jsonb_build_object('requestId',$4::text),
         jsonb_build_object('requestId',$4::text)
       )`,
      [account, `forged-provider-response-${randomUUID()}`, user, governed.requestId]
    )
  ).rejects.toThrow(/provider response admission/i);
  expect(
    (
      await f.sql().query<{ count: number }>(
        'select count(*)::int as count from public.whatsmedi_provider_response_admissions where request_id=$1',
        [governed.requestId]
      )
    ).rows[0].count
  ).toBe(1);
});
