import { beforeAll, afterAll, it, expect, vi } from 'vitest';
import { randomUUID, createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createOperationalDatabase } from '../operations/testing/database';
import {
  authorizeAccountAccess,
  type AccountAuthorization,
} from '../operations/account-authorization';
import { operate } from '../operations/service';
import { manageSupply, providerDecision, providerInbox } from './service';
import { matchSupply, type MarketplaceMatch } from '../marketplace/service';
import {
  createGate5Runtime,
  Gate5AppointmentAdapter,
} from '../medcaregpt/gate5-runtime';
import { handleSignedGate4Inbound } from '../medcaregpt/gate4-signed-inbound';
import { readGate5NextLoop } from '../medcaregpt/gate5-next-readback';

let f: Awaited<ReturnType<typeof createOperationalDatabase>>,
  actor: AccountAuthorization,
  reviewer: AccountAuthorization;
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
const matches = () => matchSupply(f.db, actor, entry.personId, requirement);
beforeAll(async () => {
  f = await createOperationalDatabase();
  for (const name of [
    '20260927090000_whatsmedi_health_os_transactions.sql',
    '20260927110000_whatsmedi_gate4_operational_execution.sql',
    '20261003120000_whatsmedi_gate5_supply.sql',
    '20261101150000_whatsmedi_gate5_account_safe.sql',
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
    .query("insert into profiles values($1,$2,'owner'),($3,$2,'admin')", [
      user,
      account,
      reviewerId,
    ]);
  actor = await authorizeAccountAccess(f.db, {
    userId: user,
    requestedAccountId: account,
  });
  reviewer = await authorizeAccountAccess(f.db, {
    userId: reviewerId,
    requestedAccountId: account,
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
  const result = await providerDecision(f.db, actor, command);
  expect(await providerDecision(f.db, actor, command)).toEqual(result);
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
  const [m] = await matchSupply(f.db, actor, entry.personId, req);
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
  expect(await matchSupply(f.db, actor, entry.personId, req)).toHaveLength(1);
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
  const [a] = await matchSupply(f.db, actor, entry.personId, req),
    [b] = await matchSupply(f.db, actor, entry.personId, req);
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
  expect(await matchSupply(f.db, actor, entry.personId, req)).toHaveLength(1);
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
  const [m] = await matchSupply(f.db, actor, entry.personId, req);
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
  expect(await matchSupply(f.db, actor, entry.personId, req)).toHaveLength(1);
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
  const [m] = await matchSupply(f.db, actor, entry.personId, {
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
