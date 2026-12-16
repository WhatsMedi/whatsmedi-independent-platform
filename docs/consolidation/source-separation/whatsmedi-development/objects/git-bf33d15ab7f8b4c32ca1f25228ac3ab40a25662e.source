import { beforeAll, afterAll, it, expect, vi } from 'vitest';
import { randomUUID, createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createOperationalDatabase } from '../operations/testing/database';
import {
  authorizeAccountAccess,
  type AccountAuthorization,
} from '../operations/account-authorization';
import { operate } from '../operations/service';
import { patient360WithHealthOS } from '../health-os/patient360';
import { handleSignedGate4Inbound } from './gate4-signed-inbound';
import { Gate4AppointmentAdapter } from './gate4-runtime';
import { readGate4NextLoop } from './gate4-next-readback';
import { ActionExecutor, ActionRegistry } from './action-execution';
import { HealthcareActionCatalog } from './action-catalog';
import { createHealthcareActionHandlers } from './healthcare-action-handlers';
let f: Awaited<ReturnType<typeof createOperationalDatabase>>,
  actor: AccountAuthorization;
const account = randomUUID(),
  user = randomUUID(),
  other = randomUUID(),
  phone = '12025550185';
let entry: Record<string, string>,
  provider: Record<string, string>,
  service: Record<string, string>,
  consent: string;
const secret = randomUUID();
beforeAll(async () => {
  vi.stubEnv('META_APP_SECRET', secret);
  f = await createOperationalDatabase();
  for (const name of [
    '20260927090000_whatsmedi_health_os_transactions.sql',
    '20260927110000_whatsmedi_gate4_operational_execution.sql',
  ])
    await f.sql().exec(await readFile('supabase/migrations/' + name, 'utf8'));
  await f
    .sql()
    .query("insert into auth.users values($1,'12025550186',now());", [user]);
  await f
    .sql()
    .query('insert into accounts(id,owner_user_id) values($1,$2)', [
      account,
      user,
    ]);
  await f.sql().query('insert into accounts(id) values($1)', [other]);
  await f
    .sql()
    .query("insert into profiles values($1,$2,'owner')", [user, account]);
  actor = await authorizeAccountAccess(f.db, {
    userId: user,
    requestedAccountId: account,
  });
  provider = await operate(f.db, actor, randomUUID(), 'provision', {
    displayName: 'SYNTHETIC Gate4 provider',
    organisationName: 'SYNTHETIC Gate4',
    clinicName: 'SYNTHETIC Gate4',
  });
  service = await operate(f.db, actor, randomUUID(), 'service', {
    providerId: provider.providerId,
    clinicId: provider.clinicId,
    name: 'SYNTHETIC consultation',
  });
  entry = await operate(f.db, actor, randomUUID(), 'entry', {
    name: 'SYNTHETIC Gate4 patient',
    phone,
  });
  consent = randomUUID();
  await f
    .sql()
    .query(
      "insert into whatsmedi_person_authorizations(id,account_id,person_id,actor_type,actor_id,purpose,relationship) values($1,$2,$3::uuid,'patient',$3::text,'appointment_booking','self')",
      [consent, account, entry.personId]
    );
  await operate(f.db, actor, randomUUID(), 'consent', {
    personId: entry.personId,
    purpose: 'care_coordination',
    channel: 'synthetic_fixture',
    evidenceReference: 'gate4-local',
  });
  await f
    .sql()
    .query(
      "insert into whatsapp_config values($1,'gate4-test-channel','connected')",
      [account]
    );
}, 30000);
afterAll(async () => {
  vi.unstubAllEnvs();
  await f?.close();
});
async function inbound(change: Record<string, unknown> = {}) {
  const messageId = randomUUID();
  const body = {
    providerId: provider.providerId,
    serviceId: service.serviceId,
    scheduledAt: '2026-09-01T10:00:00Z',
    appointmentType: 'SYNTHETIC consultation',
    confirmed: true,
    idempotencyKey: randomUUID(),
    ...change,
  };
  const text = '/health workflow.appointment ' + JSON.stringify(body);
  const rawBody = JSON.stringify({
    entry: [
      {
        changes: [
          {
            value: {
              metadata: { phone_number_id: 'gate4-test-channel' },
              messages: [
                {
                  id: messageId,
                  from: phone,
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
  await f
    .sql()
    .query(
      "insert into messages(id,conversation_id,sender_type,status,message_id,content_text) values($1,$2,'customer','delivered',$3,$4)",
      [randomUUID(), entry.conversationId, messageId, text]
    );
  return {
    rawBody,
    signature:
      'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex'),
    accountId: account,
    contactId: entry.contactId,
    conversationId: entry.conversationId,
    messageId,
    phoneNumberId: 'gate4-test-channel',
  };
}
it('runs signed intent through actual routing/runtime/executor/CRM and reconstructs Health OS/Patient360 after reopen', async () => {
  const input = await inbound();
  const result = await handleSignedGate4Inbound(f.db, input);
  expect(result.status).toBe('completed');
  if (!('executionId' in result)) throw Error('Missing durable execution');
  const id = result.executionId;
  await f.reopen();
  const view = await patient360WithHealthOS(
    f.db,
    await authorizeAccountAccess(f.db, { userId: user }),
    entry.personId
  );
  expect(
    view.healthOS.appointments.some(
      (a) => a.id === id && a.bookingState === 'pending'
    )
  ).toBe(true);
  expect(
    view.healthOS.tasks.some((t) => t.id === id && t.status === 'open')
  ).toBe(true);
  expect(view.healthOS.followUps.some((t) => t.id === id)).toBe(true);
  expect(
    view.healthOS.timeline.some(
      (t) => t.eventId === id && t.metadata.providerStatus === 'pending'
    )
  ).toBe(true);
  expect(
    view.healthOS.nextActions.some(
      (n) => n.kind === 'follow_up_due' && n.entityId === id
    )
  ).toBe(true);
  const audit = await f
    .sql()
    .query<{ metadata: { trace: { stage: string }[] } }>(
      "select metadata from whatsmedi_ai_audit where correlation_id=$1 and action='healthcare.action.finished'",
      [input.messageId]
    );
  expect(audit.rows[0].metadata.trace.map((t) => t.stage)).toEqual(
    expect.arrayContaining([
      'identity',
      'consent',
      'health_context',
      'operational_context',
      'medcaregpt',
      'agent',
      'policy',
      'action_executor',
      'provider_request',
      'provider_result',
      'result',
      'follow_up',
      'audit',
    ])
  );
  expect(JSON.stringify(audit.rows[0])).toContain(service.serviceId);
  const loop = await readGate4NextLoop(
    f.db,
    actor,
    entry.personId,
    id!,
    '2026-10-03T12:00:00Z'
  );
  expect(loop.outcome.candidate.proposedAction.input.providerId).toBe(
    provider.providerId
  );
  expect(loop.outcome.candidate.sourceContext.personId).toBe(entry.personId);
  expect(loop.outcome.candidate.executionAuthorized).toBe(false);
  expect(loop.outcome.status).toBe('completed');
  expect(loop.next.decision).toBe('coordinate_pending_request');
  expect(loop.next.automaticExecution).toBe(false);
  expect(loop.next.recommendations.some((row) => row.entityId === id)).toBe(
    true
  );
  expect(
    (
      await readGate4NextLoop(
        f.db,
        actor,
        entry.personId,
        id!,
        '2026-10-03T12:00:00Z'
      )
    ).next
  ).toEqual(loop.next);
  expect(await handleSignedGate4Inbound(f.db, input)).toEqual(result);
});
it('rejects unsigned, cross-account, substituted patient and channel contexts', async () => {
  const input = await inbound();
  for (const delta of [
    { signature: null },
    { accountId: other },
    { contactId: randomUUID() },
    { phoneNumberId: 'foreign' },
  ])
    expect(
      (await handleSignedGate4Inbound(f.db, { ...input, ...delta })).status
    ).toBe('rejected');
});
it('fails closed for malformed but correctly signed envelope structures', async () => {
  const input = await inbound();
  for (const rawBody of ['null', '{"entry":{}}', '{"entry":[null]}']) {
    const signature =
      'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex');
    expect(
      (await handleSignedGate4Inbound(f.db, { ...input, rawBody, signature }))
        .status
    ).toBe('rejected');
  }
});
it('rejects model-provided authority, unsupported actions, missing confirmation and malformed input', async () => {
  for (const delta of [
    { accountId: other, result: { status: 'completed' } },
    { actionId: 'medication.prescribe' },
    { confirmed: false },
    { scheduledAt: 'invalid' },
    { providerId: randomUUID() },
    { serviceId: randomUUID() },
  ])
    expect(
      (await handleSignedGate4Inbound(f.db, await inbound(delta))).status
    ).toBe('rejected');
});
it('rechecks missing, expired, future and revoked consent, including replay', async () => {
  const request = await inbound();
  expect((await handleSignedGate4Inbound(f.db, request)).status).toBe(
    'completed'
  );
  for (const update of [
    "status='revoked'",
    "status='expired'",
    "status='active',granted_at='2020-01-01',expires_at='2020-01-02'",
    "status='active',expires_at=null,granted_at=now()+interval '1 day'",
  ]) {
    await f
      .sql()
      .exec(
        `update whatsmedi_person_authorizations set ${update} where id='${consent}'`
      );
    expect((await handleSignedGate4Inbound(f.db, request)).status).toBe(
      'rejected'
    );
  }
  await f
    .sql()
    .query(
      "update whatsmedi_person_authorizations set status='active',expires_at=null,granted_at=now() where id=$1",
      [consent]
    );
  await f
    .sql()
    .query(
      "update whatsmedi_person_authorizations set actor_id='missing-grant' where id=$1",
      [consent]
    );
  expect((await handleSignedGate4Inbound(f.db, await inbound())).status).toBe(
    'rejected'
  );
  await f
    .sql()
    .query(
      'update whatsmedi_person_authorizations set actor_id=$1 where id=$2',
      [entry.personId, consent]
    );
});
it('conflicts changed payloads and gives concurrent requests only one durable operational effect', async () => {
  const key = randomUUID(),
    request = await inbound({ idempotencyKey: key });
  const outcomes = await Promise.all([
    handleSignedGate4Inbound(f.db, request),
    handleSignedGate4Inbound(f.db, request),
  ]);
  expect(outcomes.some((r) => r.status === 'completed')).toBe(true);
  expect(
    (
      await handleSignedGate4Inbound(
        f.db,
        await inbound({ idempotencyKey: key, appointmentType: 'changed' })
      )
    ).status
  ).toBe('rejected');
  const count = await f
    .sql()
    .query<{ n: number }>(
      'select count(*)::int as n from whatsmedi_appointments where id in (select id from whatsmedi_action_executions where account_id=$1 and idempotency_key=$2)',
      [account, key]
    );
  expect(count.rows[0].n).toBe(1);
});
it('propagates a real database/provider write failure without a success task or follow-up', async () => {
  await f
    .sql()
    .exec(
      "create function gate4_test_fault() returns trigger language plpgsql as $$ begin raise exception 'Synthetic downstream failure'; end $$; create trigger gate4_test_fault before insert on whatsmedi_appointments for each row execute function gate4_test_fault();"
    );
  try {
    const result = await handleSignedGate4Inbound(f.db, await inbound());
    expect(result.status).toBe('failed');
    if (!('executionId' in result)) throw Error('Missing failure claim');
    for (const table of [
      'whatsmedi_appointments',
      'whatsmedi_crm_actions',
      'whatsmedi_follow_ups',
    ])
      expect(
        (
          await f
            .sql()
            .query(`select id from ${table} where id=$1`, [result.executionId])
        ).rows
      ).toEqual([]);
    expect(
      (
        await f
          .sql()
          .query<{ metadata: { status: string } }>(
            'select metadata from whatsmedi_health_events where id=$1',
            [result.executionId]
          )
      ).rows[0].metadata.status
    ).toBe('failed');
    const failedLoop = await readGate4NextLoop(
      f.db,
      actor,
      entry.personId,
      result.executionId!
    );
    expect(failedLoop.outcome.status).toBe('failed');
    expect(failedLoop.next.decision).toBe('human_review_failure');
    expect(failedLoop.next.automaticExecution).toBe(false);
  } finally {
    await f
      .sql()
      .exec(
        'drop trigger gate4_test_fault on whatsmedi_appointments; drop function gate4_test_fault();'
      );
  }
});
it('rejects direct adapter execution without a durable claim', async () => {
  await expect(
    new Gate4AppointmentAdapter(f.db).create({
      providerId: provider.providerId,
      personId: entry.personId,
    })
  ).rejects.toThrow('ActionExecutor claim');
  const unsupported = async (): Promise<never> => {
    throw Error('Unsupported');
  };
  const handlers = createHealthcareActionHandlers(
    {
      providers: { search: unsupported },
      diagnostics: { search: unsupported },
      pharmacies: { search: unsupported },
    },
    {
      appointments: new Gate4AppointmentAdapter(f.db),
      diagnosticBookings: { create: unsupported },
    }
  );
  const registry = new ActionRegistry();
  registry.register({
    definition: new HealthcareActionCatalog().get('appointment.create')!,
    handler: handlers.appointmentCreate,
  });
  const executor = new ActionExecutor(registry);
  expect(
    (
      await executor.execute({
        accountId: account,
        personId: entry.personId,
        actionId: 'appointment.create',
        capability: 'appointment.create',
        correlationId: randomUUID(),
        idempotencyKey: randomUUID(),
        consentGranted: true,
        userConfirmed: true,
        input: { providerId: provider.providerId, personId: entry.personId },
      })
    ).status
  ).toBe('failed');
});
it('ordinary roles cannot execute privileged Gate 4 RPCs or read the execution ledger', async () => {
  for (const role of ['anon', 'authenticated']) {
    await f.sql().exec('set role ' + role);
    try {
      await expect(
        f
          .sql()
          .query('select public.create_whatsmedi_gate4_appointment($1)', [
            randomUUID(),
          ])
      ).rejects.toThrow();
      await expect(
        f.sql().query('select * from public.whatsmedi_action_executions')
      ).rejects.toThrow();
    } finally {
      await f.sql().exec('reset role');
    }
  }
});
it('keeps terminal execution and timeline immutable', async () => {
  const result = await handleSignedGate4Inbound(f.db, await inbound());
  if (!('executionId' in result)) throw Error('Missing execution');
  await expect(
    f
      .sql()
      .query("update whatsmedi_action_executions set result='{}' where id=$1", [
        result.executionId,
      ])
  ).rejects.toThrow('immutable');
  await expect(
    f
      .sql()
      .query('delete from whatsmedi_health_events where id=$1', [
        result.executionId,
      ])
  ).rejects.toThrow('immutable');
});
it('rolls back finalization atomically and never automatically repeats an ambiguous provider write', async () => {
  const request = await inbound();
  await f
    .sql()
    .exec(
      "create function gate4_finalize_fault() returns trigger language plpgsql as $$ begin raise exception 'Synthetic finalization failure'; end $$; create trigger gate4_finalize_fault before insert on whatsmedi_crm_actions for each row execute function gate4_finalize_fault();"
    );
  try {
    await expect(handleSignedGate4Inbound(f.db, request)).rejects.toThrow(
      'requires reconciliation'
    );
  } finally {
    await f
      .sql()
      .exec(
        'drop trigger gate4_finalize_fault on whatsmedi_crm_actions; drop function gate4_finalize_fault();'
      );
  }
  const execution = (
    await f
      .sql()
      .query<{ id: string; status: string }>(
        'select id,status from whatsmedi_action_executions where correlation_id=$1',
        [request.messageId]
      )
  ).rows[0];
  expect(execution.status).toBe('executing');
  expect(
    (
      await f
        .sql()
        .query('select id from whatsmedi_appointments where id=$1', [
          execution.id,
        ])
    ).rows
  ).toHaveLength(1);
  for (const table of [
    'whatsmedi_follow_ups',
    'whatsmedi_crm_actions',
    'whatsmedi_health_events',
  ])
    expect(
      (
        await f
          .sql()
          .query(`select id from ${table} where id=$1`, [execution.id])
      ).rows
    ).toEqual([]);
  expect(
    (
      await f
        .sql()
        .query(
          "select id from whatsmedi_ai_audit where correlation_id=$1 and action='healthcare.action.finished'",
          [request.messageId]
        )
    ).rows
  ).toEqual([]);
  expect((await handleSignedGate4Inbound(f.db, request)).status).toBe(
    'requires_human'
  );
});
it('rejects fabricated success or provider confirmation at the authoritative finisher', async () => {
  const request = {
    accountId: account,
    personId: entry.personId,
    contactId: entry.contactId,
    actorId: entry.personId,
    actionId: 'appointment.create',
    correlationId: randomUUID(),
    idempotencyKey: randomUUID(),
    userConfirmed: true,
    input: {
      workflow: 'gate4',
      providerId: provider.providerId,
      serviceId: service.serviceId,
      scheduledAt: '2026-10-01T10:00:00Z',
      appointmentType: 'SYNTHETIC',
    },
  };
  const claim = await f.db.rpc('claim_whatsmedi_action', {
    p_request: request,
    p_fingerprint: randomUUID(),
  });
  expect(claim.error).toBeNull();
  const fabricated = {
    actionId: request.actionId,
    correlationId: request.correlationId,
    idempotencyKey: request.idempotencyKey,
    status: 'completed',
    audit: { accountId: account, personId: entry.personId },
    data: {
      appointmentId: claim.data.id,
      providerId: provider.providerId,
      personId: entry.personId,
      status: 'pending',
    },
  };
  expect(
    (
      await f.db.rpc('finish_whatsmedi_gate4_action', {
        p_execution_id: claim.data.id,
        p_result: fabricated,
        p_trace: [],
      })
    ).error
  ).toBeTruthy();
  expect(
    (
      await f.db.rpc('create_whatsmedi_gate4_appointment', {
        p_execution_id: claim.data.id,
      })
    ).error
  ).toBeNull();
  expect(
    (
      await f.db.rpc('finish_whatsmedi_gate4_action', {
        p_execution_id: claim.data.id,
        p_result: {
          ...fabricated,
          data: { ...fabricated.data, status: 'confirmed' },
        },
        p_trace: [],
      })
    ).error
  ).toBeTruthy();
  expect(
    (
      await f
        .sql()
        .query<{ status: string }>(
          'select status from whatsmedi_action_executions where id=$1',
          [claim.data.id]
        )
    ).rows[0].status
  ).toBe('executing');
});
