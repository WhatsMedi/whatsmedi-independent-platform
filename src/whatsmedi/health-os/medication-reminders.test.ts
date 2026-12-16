import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { PersonId } from '../identity/types';
import {
  authorizeAccountAccess,
  type AccountAuthorization,
} from '../operations/account-authorization';
import { operate } from '../operations/service';
import { createOperationalDatabase } from '../operations/testing/database';
import {
  MedicationReminderError,
  MedicationReminderService,
  reminderDueInstant,
} from './medication-reminders';
import { SupabaseMedicationReminderRepository } from './supabase-medication-reminder-repository';

describe('Medication reminder authority (local PostgreSQL)', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
  let service: MedicationReminderService;
  let account: string;
  let user: string;
  let actor: AccountAuthorization;
  let person: PersonId;
  let medicationId: string;
  let ruleId: string;
  let activeRuleEndDate: string;

  async function provisionPerson(label: string) {
    const nextAccount = randomUUID();
    const nextUser = randomUUID();
    await fixture.sql().query(
      "insert into auth.users(id,phone,phone_confirmed_at) values($1,$2,now())",
      [nextUser, `910000${Math.floor(Math.random() * 1000000).toString().padStart(6, '0')}`]
    );
    await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [nextAccount, nextUser]);
    await fixture.sql().query("insert into profiles(user_id,account_id,account_role) values($1,$2,'owner')", [nextUser, nextAccount]);
    const nextActor = await authorizeAccountAccess(fixture.db, { userId: nextUser });
    await operate(fixture.db, nextActor, randomUUID(), 'provision', {
      displayName: `SYNTHETIC ${label}`,
      organisationName: `SYNTHETIC ${label}`,
      clinicName: `SYNTHETIC ${label}`,
    });
    const entry = await operate(fixture.db, nextActor, randomUUID(), 'entry', {
      name: `SYNTHETIC ${label} person`,
      phone: `911${Math.floor(Math.random() * 1000000000).toString().padStart(9, '0')}`,
    });
    await operate(fixture.db, nextActor, randomUUID(), 'consent', {
      personId: entry.personId,
      purpose: 'medication_action',
      channel: 'synthetic_local_fixture',
      evidenceReference: `synthetic-reminder-${label}`,
    });
    return { account: nextAccount, user: nextUser, actor: nextActor, person: entry.personId as PersonId };
  }

  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    await fixture.sql().exec(await readFile('supabase/migrations/20261103112247_health_os_reconciliation.sql', 'utf8'));
    await fixture.sql().exec(await readFile('supabase/migrations/20261105010000_caregiver_authority.sql', 'utf8'));
    await fixture.sql().exec(await readFile('supabase/migrations/20261105020000_whatsmedi_medication_reminders.sql', 'utf8'));
    ({ account, user, actor, person } = await provisionPerson('reminder'));
    const medication = randomUUID();
    await fixture.sql().query(
      `insert into public.whatsmedi_health_medications(
        id,account_id,person_id,medication_name,status,source,source_reference,verification_status,recorded_by
      ) values($1,$2,$3,'SYNTHETIC verified medication','active','provider_entered','synthetic-medication','verified',$4)`,
      [medication, account, person, user]
    );
    medicationId = medication;
    // Preserve the fixed timezone regression dates while keeping the rule
    // eligible for resume on the actual database clock.
    const horizon = await fixture.sql().query<{ end_date: string }>(
      "select greatest(date '2026-11-08', current_date + 4)::text as end_date"
    );
    activeRuleEndDate = horizon.rows[0].end_date;
    service = new MedicationReminderService(new SupabaseMedicationReminderRepository(fixture.db));
  }, 30000);

  afterAll(async () => {
    if (fixture) await fixture.close();
  });

  function createInput(commandKey = `reminder-create-${randomUUID()}`) {
    return {
      personId: person,
      commandKey,
      medicationId,
      scheduleSource: 'user_confirmed' as const,
      scheduleReference: 'synthetic-confirmed-medication-schedule',
      localTime: '09:00',
      timezone: 'Asia/Kolkata',
      startDate: '2026-11-05',
      endDate: activeRuleEndDate,
    };
  }

  it('requires a verified non-AI medication and persists a restart-safe confirmed rule', async () => {
    const unverified = randomUUID();
    await fixture.sql().query(
      `insert into public.whatsmedi_health_medications(
        id,account_id,person_id,medication_name,status,source,verification_status,recorded_by
      ) values($1,$2,$3,'SYNTHETIC unverified medication','active','provider_entered','unverified',$4)`,
      [unverified, account, person, user]
    );
    await expect(service.create(actor, { ...createInput(), medicationId: unverified })).rejects.toMatchObject({ code: '42501' } satisfies Partial<MedicationReminderError>);

    const aiSuggested = randomUUID();
    await fixture.sql().query(
      `insert into public.whatsmedi_health_medications(
        id,account_id,person_id,medication_name,status,source,verification_status,recorded_by
      ) values($1,$2,$3,'SYNTHETIC AI suggestion','active','ai_suggested','verified',$4)`,
      [aiSuggested, account, person, user]
    );
    await expect(service.create(actor, { ...createInput(), medicationId: aiSuggested })).rejects.toMatchObject({ code: '42501' } satisfies Partial<MedicationReminderError>);

    const input = createInput();
    const created = await service.create(actor, input);
    expect(created).toMatchObject({ status: 'active', replayed: false });
    ruleId = created.ruleId;
    await expect(service.create(actor, { ...input, localTime: '10:00' })).rejects.toMatchObject({ code: '23505' } satisfies Partial<MedicationReminderError>);
    const replay = await service.create(actor, input);
    expect(replay).toEqual({ ...created, replayed: true });

    await fixture.reopen();
    const freshActor = await authorizeAccountAccess(fixture.db, { userId: user });
    const snapshot = await service.read(freshActor, person);
    expect(snapshot.rules).toEqual([expect.objectContaining({ id: created.ruleId, medicationId, status: 'active', localTime: '09:00', timezone: 'Asia/Kolkata' })]);
  });

  it('materializes exactly one timezone-aware delivery-pending occurrence and supports pause, resume, snooze and cancel', async () => {
    expect(reminderDueInstant('2026-11-05', '09:00', 'Asia/Kolkata')).toBe('2026-11-05T03:30:00.000Z');
    const rule = { id: ruleId, localTime: '09:00', timezone: 'Asia/Kolkata' };
    const due = await service.materializeDue(actor, {
      personId: person,
      commandKey: `reminder-due-${randomUUID()}`,
      rule,
      localDate: '2026-11-05',
    });
    expect(due).toMatchObject({ ruleId, status: 'delivery_pending', replayed: false });
    expect(Date.parse(due.dueAt!)).toBe(Date.parse('2026-11-05T03:30:00.000Z'));
    const duplicate = await service.materializeDue(actor, {
      personId: person,
      commandKey: `reminder-duplicate-${randomUUID()}`,
      rule,
      localDate: '2026-11-05',
    });
    expect(duplicate).toMatchObject({ occurrenceId: due.occurrenceId, status: 'delivery_pending', replayed: true });
    const concurrent = await Promise.all([
      service.materializeDue(actor, { personId: person, commandKey: `reminder-concurrent-a-${randomUUID()}`, rule, localDate: '2026-11-07' }),
      service.materializeDue(actor, { personId: person, commandKey: `reminder-concurrent-b-${randomUUID()}`, rule, localDate: '2026-11-07' }),
    ]);
    expect(new Set(concurrent.map((result) => result.occurrenceId)).size).toBe(1);

    await service.pause(actor, { personId: person, commandKey: `reminder-pause-${randomUUID()}`, ruleId });
    await expect(service.materializeDue(actor, { personId: person, commandKey: `reminder-paused-due-${randomUUID()}`, rule, localDate: '2026-11-06' })).rejects.toMatchObject({ code: '42501' } satisfies Partial<MedicationReminderError>);
    await service.resume(actor, { personId: person, commandKey: `reminder-resume-${randomUUID()}`, ruleId });
    const nextDue = await service.materializeDue(actor, { personId: person, commandKey: `reminder-next-due-${randomUUID()}`, rule, localDate: '2026-11-06' });
    await service.snooze(actor, {
      personId: person,
      commandKey: `reminder-snooze-${randomUUID()}`,
      ruleId,
      occurrenceId: nextDue.occurrenceId!,
      snoozedUntil: '2026-11-06T04:00:00.000Z',
    });
    await service.cancel(actor, { personId: person, commandKey: `reminder-cancel-${randomUUID()}`, ruleId, reason: 'Synthetic user cancellation' });
    const snapshot = await service.read(actor, person);
    expect(snapshot.rules).toEqual([expect.objectContaining({ id: ruleId, status: 'cancelled' })]);
    expect(snapshot.occurrences).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: due.occurrenceId, status: 'cancelled' }),
      expect.objectContaining({ id: nextDue.occurrenceId, status: 'cancelled' }),
    ]));
  });

  it('uses one canonical local-date occurrence across a DST fallback and rejects the alternate UTC instant', async () => {
    const created = await service.create(actor, {
      ...createInput(`reminder-dst-create-${randomUUID()}`),
      localTime: '01:30',
      timezone: 'America/New_York',
      startDate: '2026-11-01',
      endDate: '2026-11-01',
    });
    const rule = { id: created.ruleId, localTime: '01:30', timezone: 'America/New_York' };
    expect(reminderDueInstant('2026-11-01', '01:30', 'America/New_York')).toBe('2026-11-01T06:30:00.000Z');
    const due = await service.materializeDue(actor, {
      personId: person,
      commandKey: `reminder-dst-due-${randomUUID()}`,
      rule,
      localDate: '2026-11-01',
    });
    expect(due).toMatchObject({ status: 'delivery_pending' });
    expect(Date.parse(due.dueAt!)).toBe(Date.parse('2026-11-01T06:30:00.000Z'));

    const repository = new SupabaseMedicationReminderRepository(fixture.db);
    await expect(
      repository.apply(actor, `reminder-dst-alternate-${randomUUID()}`, 'materialize_due', {
        personId: person,
        ruleId: created.ruleId,
        dueAt: '2026-11-01T05:30:00.000Z',
      })
    ).rejects.toMatchObject({ code: '22023' } satisfies Partial<MedicationReminderError>);
    const occurrences = await fixture.sql().query<{ count: number }>(
      'select count(*)::int as count from public.whatsmedi_medication_reminder_occurrences where rule_id=$1 and local_date=$2',
      [created.ruleId, '2026-11-01']
    );
    expect(occurrences.rows[0].count).toBe(1);
  });

  it('denies foreign, expired and revoked consent paths without producing a delivery occurrence', async () => {
    const foreign = await provisionPerson('foreign-reminder');
    await expect(service.create(foreign.actor, {
      ...createInput(`reminder-foreign-${randomUUID()}`),
      personId: person,
      medicationId,
    })).rejects.toMatchObject({ code: '42501' } satisfies Partial<MedicationReminderError>);
    expect((await fixture.sql().query<{ count: number }>(
      'select count(*)::int as count from public.whatsmedi_medication_reminder_rules where account_id=$1',
      [foreign.account]
    )).rows[0].count).toBe(0);

    await fixture.sql().query(
      "update public.whatsmedi_person_authorizations set status='revoked' where account_id=$1 and person_id=$2 and actor_type='provider' and actor_id=$3 and purpose='medication_action'",
      [account, person, user]
    );
    await expect(service.read(actor, person)).rejects.toMatchObject({ code: '42501' } satisfies Partial<MedicationReminderError>);
    await fixture.sql().query(
      "update public.whatsmedi_person_authorizations set status='active', granted_at=now()-interval '2 minutes', expires_at=now()-interval '1 minute' where account_id=$1 and person_id=$2 and actor_type='provider' and actor_id=$3 and purpose='medication_action'",
      [account, person, user]
    );
    await expect(service.read(actor, person)).rejects.toMatchObject({ code: '42501' } satisfies Partial<MedicationReminderError>);
    const occurrenceCount = await fixture.sql().query<{ count: number }>(
      'select count(*)::int as count from public.whatsmedi_medication_reminder_occurrences where account_id=$1 and person_id=$2',
      [account, person]
    );
    expect(occurrenceCount.rows[0].count).toBe(4);
  });

  it('keeps tables and RPCs server-only and audits authority operations without schedule content', async () => {
    for (const table of [
      'whatsmedi_medication_reminder_rules',
      'whatsmedi_medication_reminder_occurrences',
      'whatsmedi_medication_reminder_commands',
    ]) {
      const result = await fixture.sql().query<{ rls: boolean; anon: boolean; authenticated: boolean }>(
        `select c.relrowsecurity rls,
          has_table_privilege('anon','public.${table}','select') anon,
          has_table_privilege('authenticated','public.${table}','insert') authenticated
         from pg_class c where c.oid='public.${table}'::regclass`
      );
      expect(result.rows[0], table).toEqual({ rls: true, anon: false, authenticated: false });
    }
    const rpc = await fixture.sql().query<{ anon: boolean; authenticated: boolean; service: boolean }>(
      "select has_function_privilege('anon','public.whatsmedi_medication_reminder_apply(uuid,uuid,text,text,jsonb,text)','execute') anon, has_function_privilege('authenticated','public.whatsmedi_medication_reminder_apply(uuid,uuid,text,text,jsonb,text)','execute') authenticated, has_function_privilege('service_role','public.whatsmedi_medication_reminder_apply(uuid,uuid,text,text,jsonb,text)','execute') service"
    );
    expect(rpc.rows[0]).toEqual({ anon: false, authenticated: false, service: true });
    const audit = await fixture.sql().query<{ action: string; metadata: Record<string, unknown> }>(
      "select action,metadata from public.whatsmedi_ai_audit where account_id=$1 and action like 'medication_reminder.%' order by created_at",
      [account]
    );
    expect(audit.rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(audit.rows)).not.toMatch(/synthetic-confirmed-medication-schedule|dose|frequency/i);
  });
});
