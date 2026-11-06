import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh() {} }),
}));
const boundary = vi.hoisted(() => ({ db: null as SupabaseClient | null }));
const session = vi.hoisted(() => ({
  userId: null as string | null,
  invalid: false,
}));
vi.mock('@/lib/flows/admin-client', () => ({
  supabaseAdmin: () => boundary.db!,
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    rpc: (...args: Parameters<SupabaseClient['rpc']>) =>
      boundary.db!.rpc(...args),
    from: (...args: Parameters<SupabaseClient['from']>) =>
      boundary.db!.from(...args),
    auth: {
      getUser: async () => ({
        data: { user: session.userId ? { id: session.userId } : null },
        error: session.invalid ? new Error('Invalid synthetic session') : null,
      }),
    },
  }),
}));
import { generateApiKey } from '@/lib/api-keys/keys';
import { GET, POST } from '@/app/api/v1/health-os/route';
import HealthOSPage from '@/app/provider/patients/[personId]/health-os/page';
import PatientPage from '@/app/provider/patients/[personId]/page';
import { requireAuthorizedProvider } from '../provider-experience/page-auth';
import { patient360WithHealthOS } from './patient360';
import { renderToStaticMarkup } from 'react-dom/server';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { createOperationalDatabase } from '../operations/testing/database';
import {
  authorizeAccountAccess,
  type AccountAuthorization,
} from '../operations/account-authorization';
import { operate } from '../operations/service';
import { HealthOSService } from './service';
import { SupabaseHealthOSRepository } from './supabase-repository';
import { SupabaseHealthContextRepository } from '../health-context/supabase-repository';
import type { HealthOSCommand, HealthOSDomain } from './types';
import type { PersonId } from '../identity/types';
import {
  deriveEligibleFollowUpCandidates,
  deriveNextActions,
} from './next-action';
import { orderTimeline } from './order';
import { retireSyntheticRun } from './testing/synthetic-cleanup';

describe('Health OS local PostgreSQL integration', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>,
    actor: AccountAuthorization,
    service: HealthOSService,
    person: PersonId;
  const account = randomUUID(),
    user = randomUUID();
  const credential = generateApiKey();
  const command = (
    domain: HealthOSDomain = 'condition',
    status = 'active'
  ): HealthOSCommand => ({
    personId: person,
    purpose: 'care_coordination',
    ingestKey: randomUUID(),
    eventType: 'recorded',
    source: 'self_reported',
    timestamp: new Date().toISOString(),
    change: {
      kind: 'create',
      domain,
      status,
      displayText: 'SYNTHETIC reported context',
      ...(domain === 'observation'
        ? { valueText: 'SYNTHETIC reported value' }
        : {}),
    },
  });
  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    boundary.db = fixture.db;
    await fixture
      .sql()
      .exec(
        'create table api_keys(id uuid,account_id uuid,created_by uuid,name text,key_hash text,scopes text[],expires_at timestamptz,revoked_at timestamptz,last_used_at timestamptz)'
      );
    await fixture
      .sql()
      .exec(
        await readFile(
          'supabase/migrations/20261103112247_health_os_reconciliation.sql',
          'utf8'
        )
      );
    await fixture
      .sql()
      .query(
        "insert into auth.users(id,phone,phone_confirmed_at) values($1,'910000000322',now())",
        [user]
      );
    await fixture
      .sql()
      .query('insert into accounts(id,owner_user_id) values($1,$2)', [
        account,
        user,
      ]);
    await fixture
      .sql()
      .query("insert into profiles values($1,$2,'owner')", [user, account]);
    actor = await authorizeAccountAccess(fixture.db, { userId: user });
    await fixture
      .sql()
      .query(
        "insert into api_keys(id,account_id,created_by,name,key_hash,scopes) values($1,$2,$3,'synthetic local',$4,$5)",
        [
          randomUUID(),
          account,
          user,
          credential.hash,
          ['crm:read', 'crm:write'],
        ]
      );
    await operate(fixture.db, actor, randomUUID(), 'provision', {
      displayName: 'SYNTHETIC',
      organisationName: 'SYNTHETIC',
      clinicName: 'SYNTHETIC',
    });
    const entry = await operate(fixture.db, actor, randomUUID(), 'entry', {
      name: 'SYNTHETIC',
      phone: '910000000321',
    });
    person = entry.personId as PersonId;
    await operate(fixture.db, actor, randomUUID(), 'consent', {
      personId: person,
      purpose: 'care_coordination',
      channel: 'synthetic_fixture',
      evidenceReference: 'local-only',
    });
    service = new HealthOSService(new SupabaseHealthOSRepository(fixture.db));
  }, 30000);
  afterAll(async () => {
    if (fixture) await fixture.close();
  });
  it.each([
    { valueNumeric: 120, unit: 'mmHg' },
    { valueNumeric: 36.75, unit: 'Cel' },
    { valueNumeric: 0, unit: 'mg' },
    { valueText: 'negative', code: 'synthetic-code', codeSystem: 'synthetic' },
    { valueText: '' },
  ])(
    'preserves canonical observation %j through history, restart and Patient 360',
    async (value) => {
      const c = command('observation', 'normal');
      c.change = {
        kind: 'create',
        domain: 'observation',
        status: 'normal',
        displayText: 'SYNTHETIC measured value',
        effectiveAt: '2026-09-20T10:00:00Z',
        ...value,
      };
      const result = await service.record(actor, c);
      await fixture.reopen();
      const freshActor = await authorizeAccountAccess(fixture.db, {
        userId: user,
      });
      const view = await patient360WithHealthOS(fixture.db, freshActor, person);
      const event = view.healthOS.timeline.find(
        (e) => e.eventId === result.eventId
      )!;
      const fact = view.healthOS.observations.find(
        (o) => o.id === event.relatedEntity!.id
      )!;
      expect(fact).toMatchObject({
        ...value,
        accountId: account,
        personId: person,
        recordedBy: user,
        source: 'self_reported',
        sourceReference: `healthos:${c.ingestKey}`,
      });
      expect(Date.parse(fact.effectiveAt!)).toBe(
        Date.parse('2026-09-20T10:00:00Z')
      );
      expect(event.metadata).toMatchObject(value);
      expect(event.accountId).toBe(account);
      expect(event.personId).toBe(person);
      expect(Date.parse(event.timestamp)).toBe(Date.parse(c.timestamp));
    }
  );
  it('reconstructs in a separate Node process with fresh client, authorization and repository', async () => {
    const c = command('observation', 'normal');
    c.change = {
      kind: 'create',
      domain: 'observation',
      status: 'normal',
      displayText: 'SYNTHETIC independent runtime',
      valueNumeric: 0,
      unit: 'mg',
    };
    const result = await service.record(actor, c);
    const dataDir = fixture.sql().dataDir!;
    await fixture.sql().close();
    // The inherited fixture's reopen closes first. This handle is already closed;
    // make only its redundant close idempotent, leaving all database operations real.
    fixture.sql().close = async () => {};
    try {
      const child = await promisify(execFile)(
        process.execPath,
        [
          'node_modules/vitest/vitest.mjs',
          'run',
          '--config',
          'src/whatsmedi/health-os/testing/runtime.config.ts',
        ],
        {
          cwd: process.cwd(),
          env: {
            ...process.env,
            HEALTH_OS_LOCAL_DATA: dataDir,
            HEALTH_OS_LOCAL_USER: user,
            HEALTH_OS_LOCAL_PERSON: person,
            HEALTH_OS_LOCAL_EVENT: result.eventId,
            HEALTH_OS_PARENT_PID: String(process.pid),
          },
          timeout: 45000,
        }
      );
      expect(child.stdout).toContain('1 passed');
      const proof = JSON.parse(
        await readFile(join(dataDir, '..', 'runtime-proof.json'), 'utf8')
      );
      expect(proof.pid).not.toBe(process.pid);
      expect(proof.valueNumeric).toBe(0);
      expect(proof.eventId).toBe(result.eventId);
      expect(proof.unit).toBe('mg');
    } finally {
      await fixture.reopen();
    }
  }, 60000);
  it.each([
    {},
    { valueText: null },
    { valueNumeric: null },
    { valueNumeric: false },
    { valueText: false },
    { valueNumeric: '12' },
  ])(
    'rejects missing/unsupported observation %j at application and SQL boundaries',
    async (value) => {
      const c = command('observation', 'normal');
      c.change = {
        kind: 'create',
        domain: 'observation',
        status: 'normal',
        displayText: 'Must not become a value',
        ...value,
      } as HealthOSCommand['change'];
      await expect(service.record(actor, c)).rejects.toMatchObject({
        code: '22023',
      });
      const raw = await fixture.db.rpc('whatsmedi_health_os_record', {
        p_account: account,
        p_actor: user,
        p_command: c,
      });
      expect(raw.data).toEqual({ error: '22023' });
      expect(
        (
          await fixture
            .sql()
            .query(
              'select event_id from whatsmedi_health_ingests where ingest_key=$1',
              [c.ingestKey]
            )
        ).rows
      ).toEqual([]);
    }
  );
  it('uses real canonical session/account authorization in Patient 360 and rejects invalid sessions and stale role', async () => {
    session.userId = user;
    try {
      const authorized = await requireAuthorizedProvider();
      const view = await patient360WithHealthOS(
        authorized.db,
        authorized.authorization,
        person
      );
      expect(view.person.id).toBe(person);
      const observed = command('observation', 'normal');
      observed.change = {
        kind: 'create',
        domain: 'observation',
        status: 'normal',
        displayText: 'SYNTHETIC session observation',
        valueNumeric: 36.75,
        unit: 'Cel',
      };
      await service.record(actor, observed);
      expect(view.healthOS.person.id).toBe(person);
      const html = renderToStaticMarkup(
        await PatientPage({ params: Promise.resolve({ personId: person }) })
      );
      expect(html).toContain('Longitudinal health context');
      expect(html).toContain('36.75');
      await expect(
        patient360WithHealthOS(
          authorized.db,
          authorized.authorization,
          randomUUID()
        )
      ).rejects.toThrow();
      session.invalid = true;
      await expect(requireAuthorizedProvider()).rejects.toThrow();
      session.invalid = false;
      session.userId = null;
      await expect(requireAuthorizedProvider()).rejects.toThrow();
      session.userId = randomUUID();
      await expect(requireAuthorizedProvider()).rejects.toThrow();
      session.userId = user;
      await fixture
        .sql()
        .query("update profiles set account_role='viewer' where user_id=$1", [
          user,
        ]);
      await expect(requireAuthorizedProvider()).rejects.toThrow();
      await expect(
        patient360WithHealthOS(fixture.db, actor, person)
      ).rejects.toThrow();
    } finally {
      session.userId = null;
      session.invalid = false;
      await fixture
        .sql()
        .query("update profiles set account_role='owner' where user_id=$1", [
          user,
        ]);
    }
  });
  it('preserves authorized Gate 2 Patient 360 when the Gate 3 RPC is not deployed', async () => {
    session.userId = user;
    await fixture
      .sql()
      .exec(
        'alter function whatsmedi_health_os_snapshot(uuid,uuid,uuid,text) rename to local_test_unavailable_snapshot'
      );
    try {
      const html = renderToStaticMarkup(
        await PatientPage({ params: Promise.resolve({ personId: person }) })
      );
      expect(html).toContain('Operational care history');
      expect(html).toContain('not available in this deployment');
    } finally {
      session.userId = null;
      await fixture
        .sql()
        .exec(
          'alter function local_test_unavailable_snapshot(uuid,uuid,uuid,text) rename to whatsmedi_health_os_snapshot'
        );
    }
  });
  it('denies write isolation and elevated-client bypass; same key cannot affect another account', async () => {
    const otherUser = randomUUID(),
      otherAccount = randomUUID();
    await fixture
      .sql()
      .query('insert into auth.users(id) values($1)', [otherUser]);
    await fixture
      .sql()
      .query('insert into accounts(id,owner_user_id) values($1,$2)', [
        otherAccount,
        otherUser,
      ]);
    await fixture
      .sql()
      .query("insert into profiles values($1,$2,'owner')", [
        otherUser,
        otherAccount,
      ]);
    const outsider = await authorizeAccountAccess(fixture.db, {
      userId: otherUser,
    });
    const c = command();
    const recorded = await service.record(actor, c);
    const before = (
      await fixture
        .sql()
        .query('select count(*)::int n from whatsmedi_health_ingests')
    ).rows;
    await expect(service.record(outsider, c)).rejects.toMatchObject({
      code: '42501',
    });
    await expect(
      patient360WithHealthOS(fixture.db, outsider, person)
    ).rejects.toThrow();
    await expect(service.record({ ...actor }, c)).rejects.toMatchObject({
      code: '42501',
    });
    const raw = await fixture.db.rpc('whatsmedi_health_os_record', {
      p_account: account,
      p_actor: otherUser,
      p_command: c,
    });
    expect(raw.data).toEqual({ error: '42501' });
    expect(
      (
        await fixture
          .sql()
          .query('select count(*)::int n from whatsmedi_health_ingests')
      ).rows
    ).toEqual(before);
    expect((await service.record(actor, c)).eventId).toBe(recorded.eventId);
  });
  it.each(['revoked', 'expired', 'missing', 'stale role'])(
    'denies %s writes without mutating facts',
    async (mode) => {
      const before = (
        await fixture
          .sql()
          .query('select count(*)::int n from whatsmedi_health_conditions')
      ).rows;
      if (mode === 'stale role')
        await fixture
          .sql()
          .query("update profiles set account_role='agent' where user_id=$1", [
            user,
          ]);
      else if (mode === 'expired')
        await fixture
          .sql()
          .query(
            "update whatsmedi_person_authorizations set granted_at=now()-interval '2 days',expires_at=now()-interval '1 day' where person_id=$1",
            [person]
          );
      else
        await fixture
          .sql()
          .query(
            "update whatsmedi_person_authorizations set status='revoked' where person_id=$1",
            [person]
          );
      try {
        const c = command();
        if (mode === 'missing') c.personId = randomUUID() as PersonId;
        await expect(service.record(actor, c)).rejects.toMatchObject({
          code: '42501',
        });
        expect(
          (
            await fixture
              .sql()
              .query('select count(*)::int n from whatsmedi_health_conditions')
          ).rows
        ).toEqual(before);
      } finally {
        await fixture
          .sql()
          .query("update profiles set account_role='owner' where user_id=$1", [
            user,
          ]);
        await fixture
          .sql()
          .query(
            "update whatsmedi_person_authorizations set status='active',expires_at=null where person_id=$1",
            [person]
          );
      }
    }
  );
  it.each<[HealthOSDomain, string, string]>([
    ['condition', 'active', 'conditions'],
    ['medication', 'active', 'medications'],
    ['allergy', 'active', 'allergies'],
    ['observation', 'unknown', 'observations'],
    ['document', 'not_processed', 'reports'],
    ['encounter', 'planned', 'encounters'],
  ])(
    'persists %s with provenance and canonical journey',
    async (domain, status, collection) => {
      const result = await service.record(actor, command(domain, status));
      expect(result.replayed).toBe(false);
      expect(result.state[collection as 'conditions'][0]).toMatchObject({
        source: 'self_reported',
        verificationStatus: 'unverified',
      });
      expect(result.state.journeys).toHaveLength(1);
      expect(
        result.state.audit.some((a) => a.action === 'healthos.record')
      ).toBe(true);
    }
  );
  it('replays after database restart without another fact/event and rejects changed payload', async () => {
    const c = command();
    const first = await service.record(actor, c);
    await fixture.reopen();
    const again = await service.record(actor, c);
    expect(again.eventId).toBe(first.eventId);
    expect(again.replayed).toBe(true);
    expect(again.state.timeline).toHaveLength(first.state.timeline.length);
    await expect(
      service.record(actor, { ...c, eventType: 'changed' })
    ).rejects.toMatchObject({ code: '23505' });
  });
  it('denies fabricated authorization even with service client', async () => {
    await expect(
      service.reconstruct({ ...actor }, person, 'care_coordination')
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      authorizeAccountAccess(fixture.db, { userId: null })
    ).rejects.toThrow();
    await expect(
      authorizeAccountAccess(fixture.db, {
        userId: user,
        requestedAccountId: randomUUID(),
      })
    ).rejects.toThrow();
  });
  it('denies unknown person, malformed person and narrower consent', async () => {
    await expect(
      service.reconstruct(actor, randomUUID() as PersonId, 'care_coordination')
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      service.reconstruct(actor, 'bad' as PersonId, 'care_coordination')
    ).rejects.toMatchObject({ code: '22023' });
    await expect(
      service.reconstruct(actor, person, 'appointment_booking')
    ).rejects.toMatchObject({ code: '42501' });
  });
  it('rechecks consent before replay and rejects backdated writes after revocation', async () => {
    const c = command();
    await service.record(actor, c);
    await fixture
      .sql()
      .query(
        "update whatsmedi_person_authorizations set status='revoked' where person_id=$1",
        [person]
      );
    try {
      await expect(service.record(actor, c)).rejects.toMatchObject({
        code: '42501',
      });
      await expect(
        service.reconstruct(actor, person, 'care_coordination')
      ).rejects.toMatchObject({ code: '42501' });
    } finally {
      await fixture
        .sql()
        .query(
          "update whatsmedi_person_authorizations set status='active' where person_id=$1",
          [person]
        );
    }
  });
  it('appends status history and protects terminal facts and history', async () => {
    const created = await service.record(actor, command());
    const fact = created.state.timeline.find(
      (e) => e.eventId === created.eventId
    )!.relatedEntity!.id;
    const update: HealthOSCommand = {
      ...command(),
      change: {
        kind: 'update',
        domain: 'condition',
        entityId: fact,
        status: 'resolved',
      },
    };
    const changed = await service.record(actor, update);
    expect(
      changed.state.timeline.find((e) => e.eventId === changed.eventId)
        ?.metadata.priorStatus
    ).toBe('active');
    await expect(
      service.record(actor, {
        ...update,
        ingestKey: randomUUID(),
        change: { ...update.change, status: 'active' },
      })
    ).rejects.toMatchObject({ code: '55000' });
    await expect(
      fixture
        .sql()
        .query('delete from whatsmedi_health_events where id=$1', [
          created.eventId,
        ])
    ).rejects.toThrow(/append-only/);
    await expect(
      fixture
        .sql()
        .query(
          "update whatsmedi_health_events set title='changed' where id=$1",
          [created.eventId]
        )
    ).rejects.toThrow(/append-only/);
  });
  it('rolls back the fact and ledger when the event insert fails', async () => {
    const before = await fixture
      .sql()
      .query('select count(*)::int n from whatsmedi_health_conditions');
    await fixture
      .sql()
      .exec(
        "create function healthos_test_fail() returns trigger language plpgsql as $$begin raise exception 'synthetic failure'; end$$; create trigger healthos_test_fail before insert on whatsmedi_health_events for each row execute function healthos_test_fail();"
      );
    try {
      await expect(service.record(actor, command())).rejects.toThrow();
    } finally {
      await fixture
        .sql()
        .exec(
          'drop trigger healthos_test_fail on whatsmedi_health_events; drop function healthos_test_fail();'
        );
    }
    expect(
      (
        await fixture
          .sql()
          .query('select count(*)::int n from whatsmedi_health_conditions')
      ).rows
    ).toEqual(before.rows);
  });
  it('denies a real second account, a second patient, and stale role capabilities', async () => {
    const otherUser = randomUUID(),
      otherAccount = randomUUID();
    await fixture
      .sql()
      .query('insert into auth.users(id) values($1)', [otherUser]);
    await fixture
      .sql()
      .query('insert into accounts(id,owner_user_id) values($1,$2)', [
        otherAccount,
        otherUser,
      ]);
    await fixture
      .sql()
      .query("insert into profiles values($1,$2,'owner')", [
        otherUser,
        otherAccount,
      ]);
    const outsider = await authorizeAccountAccess(fixture.db, {
      userId: otherUser,
    });
    await expect(
      service.reconstruct(outsider, person, 'care_coordination')
    ).rejects.toMatchObject({ code: '42501' });
    const second = await operate(fixture.db, actor, randomUUID(), 'entry', {
      name: 'SYNTHETIC second',
      phone: '910000000323',
    });
    await expect(
      service.reconstruct(
        actor,
        second.personId as PersonId,
        'care_coordination'
      )
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      service.record(actor, {
        ...command(),
        personId: second.personId as PersonId,
      })
    ).rejects.toMatchObject({ code: '42501' });
    await fixture
      .sql()
      .query("update profiles set account_role='agent' where user_id=$1", [
        user,
      ]);
    try {
      await expect(
        service.reconstruct(actor, person, 'care_coordination')
      ).rejects.toMatchObject({ code: '42501' });
    } finally {
      await fixture
        .sql()
        .query("update profiles set account_role='owner' where user_id=$1", [
          user,
        ]);
    }
  });
  it('uses wall-clock consent expiry and enforces the RPC boundary for service clients', async () => {
    await fixture
      .sql()
      .query(
        "update whatsmedi_person_authorizations set granted_at=now()-interval '2 days',expires_at=now()-interval '1 day' where person_id=$1",
        [person]
      );
    try {
      await expect(
        service.record(actor, {
          ...command(),
          timestamp: '2020-01-01T00:00:00Z',
        })
      ).rejects.toMatchObject({ code: '42501' });
    } finally {
      await fixture
        .sql()
        .query(
          'update whatsmedi_person_authorizations set expires_at=null where person_id=$1',
          [person]
        );
    }
    const raw = await fixture.db.rpc('whatsmedi_health_os_snapshot', {
      p_account: account,
      p_actor: randomUUID(),
      p_person: person,
      p_purpose: 'care_coordination',
    });
    expect(raw.data).toEqual({ error: '42501' });
  });
  it('serializes concurrent replay to a single event', async () => {
    const c = command();
    const results = await Promise.all([
      service.record(actor, c),
      service.record(actor, c),
    ]);
    expect(new Set(results.map((r) => r.eventId)).size).toBe(1);
    expect(results.filter((r) => r.replayed)).toHaveLength(1);
    expect(
      (
        await fixture
          .sql()
          .query(
            'select event_id from whatsmedi_health_ingests where ingest_key=$1',
            [c.ingestKey]
          )
      ).rows
    ).toHaveLength(1);
  });
  it('conflicts concurrent changed payload across repository instances without duplicate facts', async () => {
    const c = command();
    const secondService = new HealthOSService(
      new SupabaseHealthOSRepository(fixture.db)
    );
    const before = (
      await service.reconstruct(actor, person, 'care_coordination')
    ).conditions.length;
    const results = await Promise.allSettled([
      service.record(actor, c),
      secondService.record(actor, { ...c, eventType: 'different' }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({
      reason: { code: '23505' },
    });
    expect(
      (await service.reconstruct(actor, person, 'care_coordination')).conditions
    ).toHaveLength(before + 1);
    expect(
      (
        await fixture
          .sql()
          .query(
            'select event_id from whatsmedi_health_ingests where ingest_key=$1',
            [c.ingestKey]
          )
      ).rows
    ).toHaveLength(1);
  });
  it('reconstructs existing journey, appointment, action, follow-up and outcome', async () => {
    const provision = await operate(
      fixture.db,
      actor,
      randomUUID(),
      'provision',
      {
        displayName: 'SYNTHETIC',
        organisationName: 'SYNTHETIC',
        clinicName: 'SYNTHETIC',
      }
    );
    const configured = await operate(
      fixture.db,
      actor,
      randomUUID(),
      'service',
      {
        providerId: provision.providerId,
        clinicId: provision.clinicId,
        name: 'SYNTHETIC Consultation',
      }
    );
    const state = await service.reconstruct(actor, person, 'care_coordination');
    const journeyId = state.journeys[0].id;
    for (const purpose of ['appointment_booking', 'follow_up'])
      await operate(fixture.db, actor, randomUUID(), 'consent', {
        personId: person,
        purpose,
        channel: 'synthetic_fixture',
        evidenceReference: 'local-only',
      });
    const transition = (state: string, extra: Record<string, string> = {}) =>
      operate(fixture.db, actor, randomUUID(), 'transition', {
        journeyId,
        state,
        ...extra,
      });
    await transition('INTAKE');
    await transition('NEED_IDENTIFIED', { description: 'SYNTHETIC request' });
    await transition('SERVICE_SELECTED', { serviceId: configured.serviceId });
    await transition('ACTION_PENDING', { scheduledAt: '2026-10-01T10:00:00Z' });
    await transition('ACTION_COMPLETED', {
      evidenceReference: 'SYNTHETIC local attestation',
    });
    await transition('FOLLOW_UP_DUE', { scheduledAt: '2026-10-02T10:00:00Z' });
    await transition('FOLLOW_UP_COMPLETED', {
      evidenceReference: 'SYNTHETIC local follow-up',
    });
    await transition('OUTCOME_RECORDED', { result: 'SYNTHETIC resolution' });
    await transition('CLOSED');
    const result = await service.reconstruct(
      actor,
      person,
      'care_coordination'
    );
    expect(result.appointments).toHaveLength(1);
    expect(result.tasks.length).toBeGreaterThan(0);
    expect(result.followUps).toHaveLength(1);
    expect(result.outcomes).toHaveLength(1);
    expect(result.journeys[0].state).toBe('CLOSED');
    expect(result.carePlans).toEqual([]);
    expect(
      result.timeline.some((e) => e.eventType === 'gate2.transition')
    ).toBe(true);
  });
  it('proves production HTTP authentication, account check, write, replay and read-back', async () => {
    const headers = {
      Authorization: `Bearer ${credential.plaintext}`,
      'Content-Type': 'application/json',
    };
    expect(
      (await GET(new Request('http://localhost/api/v1/health-os'))).status
    ).toBe(401);
    expect(
      (
        await POST(
          new Request('http://localhost/api/v1/health-os', {
            method: 'POST',
            body: '{}',
          })
        )
      ).status
    ).toBe(401);
    const c = command();
    const post = (body: unknown) =>
      POST(
        new Request('http://localhost/api/v1/health-os', {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
        })
      );
    expect((await post({ ...c, accountId: randomUUID() })).status).toBe(403);
    expect((await post({ ...c, personId: 'bad' })).status).toBe(400);
    expect(
      (
        await post({
          ...c,
          ingestKey: randomUUID(),
          source: 'document_extracted',
        })
      ).status
    ).toBe(400);
    const first = await post(c);
    expect(first.status).toBe(200);
    expect((await (await post(c)).json()).data.replayed).toBe(true);
    const read = await GET(
      new Request(`http://localhost/api/v1/health-os?personId=${person}`, {
        headers,
      })
    );
    expect(read.status).toBe(200);
    expect(read.headers.get('Cache-Control')).toBe('no-store');
    expect((await read.json()).data.person.id).toBe(person);
  });
  it('reads observations and events through the canonical Health Context columns', async () => {
    await service.record(actor, {
      ...command('observation', 'normal'),
      change: {
        kind: 'create',
        domain: 'observation',
        status: 'normal',
        displayText: 'SYNTHETIC canonical observation label',
        valueNumeric: 42,
        unit: 'synthetic',
      },
    });

    const items = await new SupabaseHealthContextRepository(
      fixture.db
    ).getHealthContextItems(
      account,
      person,
      'care_coordination',
      'patient',
      ['observation', 'event']
    );

    expect(items.some((item) => item.displayText === 'SYNTHETIC canonical observation label')).toBe(true);
    expect(items.some((item) => item.domain === 'event' && item.effectiveAt !== null)).toBe(true);
  });
  it('renders the patient timeline and explicit uncertainty; denied person reveals no facts', async () => {
    session.userId = user;
    const html = renderToStaticMarkup(
      await HealthOSPage({ params: Promise.resolve({ personId: person }) })
    );
    expect(html).toContain('Patient timeline');
    expect(html).toContain('unverified');
    expect(html).toContain('not diagnoses');
    expect(html).toContain('SYNTHETIC reported context');
    expect(html).toContain('gate2.transition');
    const denied = renderToStaticMarkup(
      await HealthOSPage({
        params: Promise.resolve({ personId: randomUUID() }),
      })
    );
    expect(denied).toContain('No patient data');
    expect(denied).not.toContain('SYNTHETIC reported context');
    session.userId = null;
  });
  it('enables ledger RLS, denies public execution, and audits failed access', async () => {
    const rls = await fixture
      .sql()
      .query<{ relrowsecurity: boolean }>(
        "select relrowsecurity from pg_class where relname='whatsmedi_health_ingests'"
      );
    expect(rls.rows[0].relrowsecurity).toBe(true);
    const permissions = await fixture
      .sql()
      .query<{ allowed: boolean }>(
        "select has_function_privilege('anon','public.whatsmedi_health_os_snapshot(uuid,uuid,uuid,text)','execute') allowed"
      );
    expect(permissions.rows[0].allowed).toBe(false);
    for (const role of ['anon', 'authenticated', 'service_role']) {
      const privileges = await fixture.sql().query<{
        record: boolean;
        snapshot: boolean;
        guard: boolean;
        permission: boolean;
        insert: boolean;
        update: boolean;
        delete: boolean;
      }>(
        `select
        has_function_privilege($1,'public.whatsmedi_health_os_record(uuid,uuid,jsonb)','execute') record,
        has_function_privilege($1,'public.whatsmedi_health_os_snapshot(uuid,uuid,uuid,text)','execute') snapshot,
        has_function_privilege($1,'public.whatsmedi_health_os_guard(uuid,uuid,uuid,text,boolean)','execute') guard,
        has_function_privilege($1,'public.whatsmedi_require_permission(uuid,uuid,text)','execute') permission,
        has_table_privilege($1,'public.whatsmedi_health_ingests','insert') "insert",
        has_table_privilege($1,'public.whatsmedi_health_ingests','update') "update",
        has_table_privilege($1,'public.whatsmedi_health_ingests','delete') "delete"`,
        [role]
      );
      expect(privileges.rows[0]).toEqual({
        record: role === 'service_role',
        snapshot: role === 'service_role',
        guard: false,
        permission: role === 'service_role',
        insert: false,
        update: false,
        delete: false,
      });
    }
    await expect(
      fixture
        .sql()
        .query('select public.whatsmedi_require_permission($1,$2,null)', [
          account,
          user,
        ])
    ).rejects.toMatchObject({ code: '42501' });
    const audit = await fixture
      .sql()
      .query<{ n: number }>(
        "select count(*)::int n from whatsmedi_ai_audit where action='healthos.read.denied'"
      );
    expect(audit.rows[0].n).toBeGreaterThan(0);
  });
  it('does not commit fact, history or ingest when successful audit insertion fails', async () => {
    const c = command();
    const before = await service.reconstruct(
      actor,
      person,
      'care_coordination'
    );
    await fixture
      .sql()
      .exec(
        "create function healthos_audit_fail() returns trigger language plpgsql as $$begin if new.action='healthos.record' then raise exception 'synthetic audit failure'; end if; return new; end$$; create trigger healthos_audit_fail before insert on whatsmedi_ai_audit for each row execute function healthos_audit_fail();"
      );
    try {
      await expect(service.record(actor, c)).rejects.toThrow();
    } finally {
      await fixture
        .sql()
        .exec(
          'drop trigger healthos_audit_fail on whatsmedi_ai_audit; drop function healthos_audit_fail();'
        );
    }
    const after = await service.reconstruct(actor, person, 'care_coordination');
    expect(after.conditions).toEqual(before.conditions);
    expect(after.timeline).toEqual(before.timeline);
    expect(
      (
        await fixture
          .sql()
          .query('select * from whatsmedi_health_ingests where ingest_key=$1', [
            c.ingestKey,
          ])
      ).rows
    ).toEqual([]);
  });
  it('retires only exact run credentials/consent, preserves unrelated records/history and is idempotent', async () => {
    const runId = randomUUID(),
      apiKeyId = randomUUID();
    const marker = `gate3-cert:${runId}`;
    const entry = await operate(fixture.db, actor, randomUUID(), 'entry', {
      name: marker,
      phone: '910000000329',
    });
    const grant = await operate(fixture.db, actor, randomUUID(), 'consent', {
      personId: entry.personId,
      purpose: 'care_coordination',
      channel: 'synthetic_fixture',
      evidenceReference: marker,
    });
    await fixture
      .sql()
      .query(
        'insert into api_keys(id,account_id,created_by,name,key_hash,scopes) values($1,$2,$3,$4,$5,$6)',
        [apiKeyId, account, user, marker, generateApiKey().hash, ['crm:read']]
      );
    const c = {
      ...command(),
      personId: entry.personId as PersonId,
      ingestKey: `${marker}:fact`,
    };
    const recorded = await service.record(actor, c);
    const manifest = {
      runId,
      accountId: account,
      personId: entry.personId,
      actorId: user,
      apiKeyId,
      consentIds: [grant.authorizationId],
    };
    const before = await service.reconstruct(
      actor,
      person,
      'care_coordination'
    );
    await expect(
      retireSyntheticRun(fixture.sql(), { ...manifest, personId: person })
    ).rejects.toThrow('not owned');
    await expect(
      retireSyntheticRun(fixture.sql(), { ...manifest, runId: randomUUID() })
    ).rejects.toThrow('not owned');
    expect(
      (
        await fixture
          .sql()
          .query<{ revoked_at: unknown }>(
            'select revoked_at from api_keys where id=$1',
            [apiKeyId]
          )
      ).rows[0].revoked_at
    ).toBeNull();
    expect((await retireSyntheticRun(fixture.sql(), manifest)).retired).toBe(
      true
    );
    expect((await retireSyntheticRun(fixture.sql(), manifest)).retired).toBe(
      true
    );
    await expect(service.record(actor, c)).rejects.toMatchObject({
      code: '42501',
    });
    const after = await service.reconstruct(actor, person, 'care_coordination');
    expect(after.conditions).toEqual(before.conditions);
    expect(after.timeline).toEqual(before.timeline);
    expect(
      (
        await fixture
          .sql()
          .query('select id from whatsmedi_health_events where id=$1', [
            recorded.eventId,
          ])
      ).rows
    ).toHaveLength(1);
    expect(
      (
        await fixture
          .sql()
          .query(
            'select id from whatsmedi_ai_audit where correlation_id=$1 and action=$2',
            [marker, 'healthos.synthetic.retired']
          )
      ).rows
    ).toHaveLength(1);
    expect(
      (
        await fixture
          .sql()
          .query<{ revoked_at: unknown }>(
            'select revoked_at from api_keys where id=$1',
            [apiKeyId]
          )
      ).rows[0].revoked_at
    ).not.toBeNull();
  });
});

it('orders equal instants by event ID rather than timezone spelling', () => {
  const event = {
    eventId: 'b',
    timestamp: '2026-09-27T10:00:00+01:00',
  } as Parameters<typeof orderTimeline>[0][number];
  expect(
    orderTimeline([
      event,
      { ...event, eventId: 'a', timestamp: '2026-09-27T09:00:00Z' },
    ]).map((e) => e.eventId)
  ).toEqual(['a', 'b']);
});

it('keeps extracted but unverified reports in review and sorts due steps deterministically', () => {
  const state = {
    followUps: [
      { id: 'b', status: 'pending', scheduledAt: '2026-01-01T00:00:00Z' },
      { id: 'a', status: 'pending', scheduledAt: '2026-01-01T00:00:00Z' },
    ],
    appointments: [],
    tasks: [],
    journeys: [],
    reports: [
      {
        id: 'report',
        verificationStatus: 'unverified',
        status: 'completed',
      } as import('./types').HealthOSFact,
    ],
  };
  expect(
    deriveNextActions(state, '2026-09-27T00:00:00Z').map((a) => a.entityId)
  ).toEqual(['a', 'b', 'report']);
  expect(() => deriveNextActions(state, 'invalid')).toThrow(/evaluation time/);
});

it('does not fabricate due dates or revive terminal operational work', () => {
  expect(
    deriveNextActions(
      {
        followUps: [{ id: 'f', status: 'pending', scheduledAt: null }],
        appointments: [
          {
            id: 'a',
            status: 'completed',
            scheduledAt: null,
            bookingState: 'pending',
          },
        ],
        reports: [],
        tasks: [{ id: 't', title: 'task', status: 'open' }],
        journeys: [{ id: 'j', state: 'CLOSED' }],
      },
      new Date().toISOString()
    )
  ).toEqual([]);
});

it('creates deterministic no-send follow-up candidates only for active self authorization', () => {
  const now = '2026-09-27T00:00:00Z';
  const state = {
    person: { id: 'person-self' as PersonId, displayName: 'Synthetic seeker' },
    consent: [
      {
        actorType: 'patient',
        actorId: 'person-self',
        relationship: 'self',
        purpose: 'follow_up' as const,
        status: 'active' as const,
        expiresAt: null,
      },
    ],
    followUps: [
      { id: 'later', status: 'scheduled', scheduledAt: '2026-09-28T00:00:00Z' },
      { id: 'b', status: 'scheduled', scheduledAt: '2026-09-26T00:00:00Z' },
      { id: 'a', status: 'pending', scheduledAt: '2026-09-26T00:00:00Z' },
      { id: 'done', status: 'completed', scheduledAt: '2026-09-20T00:00:00Z' },
    ],
  };
  expect(
    deriveEligibleFollowUpCandidates(state, now).map((candidate) => ({
      id: candidate.entityId,
      delivery: candidate.delivery,
      purpose: candidate.purpose,
    }))
  ).toEqual([
    { id: 'a', delivery: 'candidate_only', purpose: 'follow_up' },
    { id: 'b', delivery: 'candidate_only', purpose: 'follow_up' },
  ]);

  for (const consent of [
    { ...state.consent[0], status: 'revoked' as const },
    { ...state.consent[0], expiresAt: '2026-09-26T23:59:59Z' },
    { ...state.consent[0], actorId: 'other-person' },
    { ...state.consent[0], purpose: 'care_coordination' as const },
  ]) {
    expect(
      deriveEligibleFollowUpCandidates({ ...state, consent: [consent] }, now)
    ).toEqual([]);
  }
});
