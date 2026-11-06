import {
  beforeAll,
  beforeEach,
  afterAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { createActionDatabase } from './testing/action-database';
import {
  createWhatsMediGate1ProductionRuntime,
  type ProductionAppointmentRequest,
} from './gate-1-production-runtime';
import { handleWhatsAppHealthRequest } from '../agent-runtime/whatsapp-health-adapter';
import { IdentityService } from '../identity/service';
import { SupabaseIdentityRepository } from '../identity/supabase-repository';

const accountId = '10000000-0000-4000-8000-000000000001';
const contactId = '20000000-0000-4000-8000-000000000001';
const providerId = '30000000-0000-4000-8000-000000000001';
let f: Awaited<ReturnType<typeof createActionDatabase>>;
let input: ProductionAppointmentRequest;
let identity: IdentityService;
let personId: string;
const contact = {
  accountId,
  externalContactId: contactId,
  phone: '15551234567',
  name: 'Gate 1 synthetic patient',
};
beforeAll(async () => {
  f = await createActionDatabase();
  await f.sql().query('insert into accounts(id) values($1)', [accountId]);
  await f
    .sql()
    .query('insert into contacts(id,account_id,phone) values($1,$2,$3)', [
      contactId,
      accountId,
      contact.phone,
    ]);
  identity = new IdentityService(new SupabaseIdentityRepository(f.db));
  personId = (await identity.resolveWhatsMediContact(contact)).person.id;
  await f
    .sql()
    .query(
      'insert into whatsmedi_person_accounts(account_id,person_id) values($1,$2)',
      [accountId, personId]
    );
  await f
    .sql()
    .query(
      "insert into whatsmedi_person_authorizations(account_id,person_id,actor_type,actor_id,purpose,relationship) values($1,$2::uuid,'patient',$2::text,'appointment_booking','self')",
      [accountId, personId]
    );
}, 30000);
beforeEach(async () => {
  f.setFinishFailure(false);
  await f
    .sql()
    .exec(
      "truncate whatsmedi_action_executions, whatsmedi_appointments, whatsmedi_follow_ups, whatsmedi_ai_audit; update whatsmedi_person_authorizations set status='active', expires_at=null, granted_at=now(), relationship='self'; update whatsmedi_person_accounts set status='active';"
    );
  input = {
    contact,
    actorId: contactId,
    correlationId: 'gate1-message',
    idempotencyKey: 'gate1-key',
    actionId: 'appointment.create',
    providerId,
    scheduledAt: '2026-10-01T10:00:00Z',
    appointmentType: 'consultation',
    userConfirmed: true,
  };
});
afterAll(async () => {
  if (f) await f.close();
});

async function count(table: string) {
  if (!/^whatsmedi_[a-z_]+$/.test(table)) throw new Error('Invalid table');
  return Number(
    (await f.sql().query<{ n: number }>('select count(*) as n from ' + table))
      .rows[0].n
  );
}
const run = () =>
  createWhatsMediGate1ProductionRuntime({ db: f.db }).execute(input);

describe('Gate 1 production composition with persisted PostgreSQL state', () => {
  it('enters the existing WhatsApp application boundary, executes the real CRM adapter, and reads back the entire chain', async () => {
    const response = await handleWhatsAppHealthRequest(
      f.db,
      identity,
      contact,
      {
        accountId,
        actorType: 'patient',
        actorId: contactId,
        correlationId: input.correlationId,
        message:
          'appointment.request ' +
          JSON.stringify({
            providerId,
            scheduledAt: input.scheduledAt,
            appointmentType: input.appointmentType,
            confirmed: true,
            idempotencyKey: input.idempotencyKey,
          }),
      }
    );
    expect(response.status).toBe('completed');
    const row = (
      await f
        .sql()
        .query<{ result: Record<string, unknown>; status: string }>(
          'select result,status from whatsmedi_action_executions'
        )
    ).rows[0];
    expect(row.status).toBe('completed');
    expect(row.result).toMatchObject({
      status: 'completed',
      data: { status: 'pending', personId, providerId },
      followUpId: expect.any(String),
    });
    const appointment = (
      await f
        .sql()
        .query<{ id: string }>('select * from whatsmedi_appointments')
    ).rows[0];
    expect(appointment).toMatchObject({
      person_id: personId,
      account_id: accountId,
      status: 'scheduled',
    });
    const follow = (
      await f.sql().query<{ id: string }>('select * from whatsmedi_follow_ups')
    ).rows[0];
    expect(follow).toMatchObject({
      person_id: personId,
      appointment_id: appointment.id,
      follow_up_type: 'provider_confirmation',
    });
    const audit = (
      await f
        .sql()
        .query<{
          metadata: {
            trace: { stage: string }[];
            personId: string;
            actorId: string;
            followUpId: string;
          };
        }>(
          "select metadata from whatsmedi_ai_audit where action='healthcare.action.finished'"
        )
    ).rows[0].metadata;
    expect(audit).toMatchObject({
      personId,
      actorId: personId,
      followUpId: follow.id,
    });
    expect(audit.trace.map((e) => e.stage)).toEqual([
      'identity',
      'consent',
      'health_context',
      'medcaregpt',
      'claim',
      'agent',
      'policy',
      'action_executor',
      'provider_request',
      'provider_result',
      'agent_result',
      'result',
      'follow_up',
      'audit',
    ]);
    await f.reopen();
    const replay = await run();
    expect(replay).toEqual(row.result);
    expect(await count('whatsmedi_appointments')).toBe(1);
    expect(await count('whatsmedi_follow_ups')).toBe(1);
  });
  it.each(['revoked', 'expired'])(
    'rejects %s consent with durable audit and no writes',
    async (status) => {
      await f
        .sql()
        .query('update whatsmedi_person_authorizations set status=$1', [
          status,
        ]);
      expect((await run()).status).toBe('rejected');
      expect(await count('whatsmedi_appointments')).toBe(0);
      expect(await count('whatsmedi_action_executions')).toBe(0);
      expect(await count('whatsmedi_ai_audit')).toBe(1);
    }
  );
  it('rejects absent consent even for patient self-access', async () => {
    await f
      .sql()
      .exec("update whatsmedi_person_authorizations set purpose='follow_up'");
    try {
      expect((await run()).status).toBe('rejected');
    } finally {
      await f
        .sql()
        .exec(
          "update whatsmedi_person_authorizations set purpose='appointment_booking'"
        );
    }
    expect(await count('whatsmedi_appointments')).toBe(0);
  });
  it('rejects an expired active grant', async () => {
    await f
      .sql()
      .exec(
        "update whatsmedi_person_authorizations set granted_at=now()-interval '2 days', expires_at=now()-interval '1 day'"
      );
    expect((await run()).status).toBe('rejected');
  });
  it('rejects an invalid actor and records attribution', async () => {
    input.actorId = providerId;
    expect((await run()).status).toBe('rejected');
    const metadata = (
      await f
        .sql()
        .query<{ metadata: Record<string, unknown> }>(
          'select metadata from whatsmedi_ai_audit'
        )
    ).rows[0].metadata;
    expect(metadata).toMatchObject({
      actorId: providerId,
      personId,
      contactId,
    });
    expect(await count('whatsmedi_appointments')).toBe(0);
  });
  it('rejects unresolved identity', async () => {
    input.contact = { ...contact, phone: '' };
    expect((await run()).status).toBe('rejected');
    expect(await count('whatsmedi_ai_audit')).toBe(1);
  });
  it('rejects inactive membership before provider execution', async () => {
    await f
      .sql()
      .exec("update whatsmedi_person_accounts set status='inactive'");
    expect((await run()).status).toBe('rejected');
    expect(await count('whatsmedi_appointments')).toBe(0);
  });
  it.each(['pharmacy.order', 'appointment.cancel'])(
    'rejects unauthorized action %s',
    async (actionId) => {
      input.actionId = actionId;
      expect((await run()).status).toBe('rejected');
      expect(await count('whatsmedi_appointments')).toBe(0);
    }
  );
  it('requires explicit confirmation', async () => {
    input.userConfirmed = false;
    expect((await run()).status).toBe('rejected');
  });
  it('rejects a future-dated grant at the durable authorization boundary', async () => {
    await f
      .sql()
      .exec(
        "update whatsmedi_person_authorizations set granted_at=now()+interval '1 day'"
      );
    expect((await run()).status).toBe('rejected');
    expect(await count('whatsmedi_appointments')).toBe(0);
    expect(await count('whatsmedi_ai_audit')).toBe(1);
  });
  it('rechecks consent at the real adapter write boundary', async () => {
    const { WhatsMediCrmAppointmentAdapter } =
      await import('./whatsmedi-crm-appointment-adapter');
    const real = new WhatsMediCrmAppointmentAdapter(f.db);
    const result = await createWhatsMediGate1ProductionRuntime({
      db: f.db,
      appointments: {
        async create(request) {
          await f
            .sql()
            .exec(
              "update whatsmedi_person_authorizations set status='revoked'"
            );
          return real.create(request);
        },
      },
    }).execute(input);
    expect(result.status).toBe('failed');
    expect(await count('whatsmedi_appointments')).toBe(0);
    expect(await count('whatsmedi_follow_ups')).toBe(0);
  });
  it('coalesces independent runtime requests through the database claim', async () => {
    const results = await Promise.all([run(), run(), run()]);
    expect(results.some((r) => r.status === 'completed')).toBe(true);
    expect(await count('whatsmedi_action_executions')).toBe(1);
    expect(await count('whatsmedi_appointments')).toBe(1);
    expect(await count('whatsmedi_follow_ups')).toBe(1);
  });
  it('rejects changed payload under the same durable key', async () => {
    await run();
    input.appointmentType = 'different';
    expect((await run()).status).toBe('rejected');
    expect(await count('whatsmedi_appointments')).toBe(1);
  });
  it('rechecks revocation before returning a durable replay', async () => {
    await run();
    await f
      .sql()
      .exec("update whatsmedi_person_authorizations set status='revoked'");
    expect((await run()).status).toBe('rejected');
    expect(await count('whatsmedi_appointments')).toBe(1);
  });
  it.each(['accepted', 'confirmed', 'rejected', 'failed'] as const)(
    'persists a provider %s response without fabricating a different state',
    async (status) => {
      const provider = {
        create: vi.fn(async () => ({
          appointmentId: 'external-123',
          personId,
          providerId,
          status,
        })),
      };
      const result = await createWhatsMediGate1ProductionRuntime({
        db: f.db,
        appointments: provider,
      }).execute(input);
      expect(result.data).toMatchObject({ status });
      expect(result.status).toBe(
        status === 'rejected' || status === 'failed' ? status : 'completed'
      );
      expect(await count('whatsmedi_follow_ups')).toBe(
        status === 'rejected' || status === 'failed' ? 0 : 1
      );
      const replay = await createWhatsMediGate1ProductionRuntime({
        db: f.db,
        appointments: provider,
      }).execute(input);
      expect(replay).toEqual(result);
      expect(provider.create).toHaveBeenCalledTimes(1);
    }
  );
  it('persists provider exceptions and never retries an uncertain write', async () => {
    const provider = {
      create: vi.fn(async () => {
        throw new Error('Provider unavailable');
      }),
    };
    const runtime = createWhatsMediGate1ProductionRuntime({
      db: f.db,
      appointments: provider,
    });
    const result = await runtime.execute(input);
    expect(result.status).toBe('failed');
    expect(await runtime.execute(input)).toEqual(result);
    expect(provider.create).toHaveBeenCalledTimes(1);
    expect(await count('whatsmedi_ai_audit')).toBe(3);
  });
  it('fails closed if result persistence fails after a provider write', async () => {
    f.setFinishFailure(true);
    await expect(run()).rejects.toThrow('reconciliation');
    f.setFinishFailure(false);
    await f.reopen();
    expect((await run()).status).toBe('requires_human');
    expect(await count('whatsmedi_appointments')).toBe(1);
    expect(await count('whatsmedi_follow_ups')).toBe(0);
  });
  it('rolls back result and follow-up when audit insertion fails', async () => {
    await f
      .sql()
      .exec(
        "alter table whatsmedi_ai_audit add constraint fail_finish check(action <> 'healthcare.action.finished')"
      );
    try {
      await expect(run()).rejects.toThrow('reconciliation');
      expect(await count('whatsmedi_follow_ups')).toBe(0);
      expect(
        (
          await f
            .sql()
            .query<{ status: string }>(
              'select status from whatsmedi_action_executions'
            )
        ).rows[0].status
      ).toBe('executing');
    } finally {
      await f
        .sql()
        .exec('alter table whatsmedi_ai_audit drop constraint fail_finish');
    }
  });
  it('denies direct authenticated access to action RPCs', async () => {
    await f.sql().exec('set role authenticated');
    try {
      await expect(
        f.sql().query("select claim_whatsmedi_action('{}'::jsonb,'x')")
      ).rejects.toThrow('permission denied');
    } finally {
      await f.sql().exec('reset role');
    }
  });
});
