import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { PersonId } from '../identity/types';
import { authorizeAccountAccess } from '../operations/account-authorization';
import { operate } from '../operations/service';
import { createOperationalDatabase } from '../operations/testing/database';
import {
  deriveSupportedEngagementCandidates,
  HealthEngagementError,
  HealthEngagementService,
  UNSUPPORTED_ENGAGEMENT_KINDS,
} from './engagement-candidates';
import { SupabaseHealthEngagementRepository } from './supabase-engagement-candidate-repository';

describe('Health OS deterministic engagement candidate ledger (local PostgreSQL)', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
  let service: HealthEngagementService;
  let account: string;
  let user: string;
  let actor: Awaited<ReturnType<typeof authorizeAccountAccess>>;
  let person: PersonId;
  let contact: string;
  let followUp: string;
  let report: string;
  let appointment: string;
  let medication: string;
  let reminderRule: string;
  let reminderOccurrence: string;
  let providerRequest: string;

  async function grantSelfConsent(purpose: string) {
    await fixture.sql().query(
      `insert into public.whatsmedi_person_authorizations(
        account_id,person_id,actor_type,actor_id,purpose,relationship
      ) values($1,$2,'patient',$3,$4,'self')`,
      [account, person, person, purpose]
    );
  }

  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    await fixture
      .sql()
      .exec(
        await readFile(
          'supabase/migrations/20261103112247_health_os_reconciliation.sql',
          'utf8'
        )
      );
    // The production Gate 5 migration owns this durable table. The focused
    // engagement fixture supplies its exact read contract so this test can
    // exercise the candidate boundary without duplicating Gate 5 provisioning.
    await fixture.sql().exec(`
      create table public.whatsmedi_provider_requests(
        id uuid primary key,
        account_id uuid not null references public.accounts(id),
        person_id uuid not null,
        state text not null,
        reservation_expires_at timestamptz not null,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      );
    `);
    await fixture
      .sql()
      .exec(
        await readFile(
          'supabase/migrations/20261105010000_caregiver_authority.sql',
          'utf8'
        )
      );
    await fixture
      .sql()
      .exec(
        await readFile(
          'supabase/migrations/20261105020000_whatsmedi_medication_reminders.sql',
          'utf8'
        )
      );
    await fixture
      .sql()
      .exec(
        await readFile(
          'supabase/migrations/20261105030000_health_os_engagement_candidates.sql',
          'utf8'
        )
      );
    account = randomUUID();
    user = randomUUID();
    await fixture
      .sql()
      .query(
        "insert into auth.users(id,phone,phone_confirmed_at) values($1,'910000000881',now())",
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
      .query("insert into profiles(user_id,account_id,account_role) values($1,$2,'owner')", [
        user,
        account,
      ]);
    actor = await authorizeAccountAccess(fixture.db, { userId: user });
    await operate(fixture.db, actor, randomUUID(), 'provision', {
      displayName: 'SYNTHETIC engagement provider',
      organisationName: 'SYNTHETIC engagement organisation',
      clinicName: 'SYNTHETIC engagement clinic',
    });
    const entry = await operate(fixture.db, actor, randomUUID(), 'entry', {
      name: 'SYNTHETIC engagement person',
      phone: '910000000882',
    });
    person = entry.personId as PersonId;
    contact = entry.contactId;
    await operate(fixture.db, actor, randomUUID(), 'consent', {
      personId: person,
      purpose: 'care_coordination',
      channel: 'synthetic_local_fixture',
      evidenceReference: 'engagement-candidate-test',
    });
    await Promise.all([
      grantSelfConsent('follow_up'),
      grantSelfConsent('care_coordination'),
      grantSelfConsent('appointment_booking'),
      grantSelfConsent('medication_action'),
    ]);
    const past = new Date(Date.now() - 60_000).toISOString();
    followUp = randomUUID();
    appointment = randomUUID();
    report = randomUUID();
    medication = randomUUID();
    reminderRule = randomUUID();
    reminderOccurrence = randomUUID();
    providerRequest = randomUUID();
    await fixture.sql().query(
      `insert into public.whatsmedi_follow_ups(
        id,account_id,contact_id,person_id,follow_up_type,scheduled_at
      ) values($1,$2,$3,$4,'synthetic_follow_up',$5)`,
      [followUp, account, contact, person, past]
    );
    await fixture.sql().query(
      `insert into public.whatsmedi_appointments(
        id,account_id,contact_id,person_id,appointment_type,status,scheduled_at
      ) values($1,$2,$3,$4,'synthetic_appointment','scheduled',$5)`,
      [appointment, account, contact, person, past]
    );
    await fixture.sql().query(
      `insert into public.whatsmedi_health_documents(
        id,account_id,person_id,document_type,title,source,extraction_status,
        verification_status,recorded_by
      ) values($1,$2,$3,'report','SYNTHETIC completed report','provider_entered',
        'completed','unverified',$4)`,
      [report, account, person, user]
    );
    await fixture.sql().query(
      `insert into public.whatsmedi_health_medications(
        id,account_id,person_id,medication_name,status,source,source_reference,
        verification_status,recorded_by
      ) values($1,$2,$3,'SYNTHETIC verified engagement medication','active',
        'provider_entered','synthetic-engagement-medication','verified',$4)`,
      [medication, account, person, user]
    );
    await fixture.sql().query(
      `insert into public.whatsmedi_medication_reminder_rules(
        id,account_id,person_id,medication_id,schedule_source,schedule_reference,
        local_time,timezone,start_date,created_by
      ) values($1,$2,$3,$4,'user_confirmed','synthetic-confirmed-engagement-schedule',
        '09:00','Asia/Kolkata','2026-11-01',$5)`,
      [reminderRule, account, person, medication, user]
    );
    await fixture.sql().query(
      `insert into public.whatsmedi_medication_reminder_occurrences(
        id,account_id,person_id,rule_id,local_date,due_at,created_by
      ) values($1,$2,$3,$4,'2026-11-01',now()-interval '1 minute',$5)`,
      [reminderOccurrence, account, person, reminderRule, user]
    );
    await fixture.sql().query(
      `insert into public.whatsmedi_provider_requests(
        id,account_id,person_id,state,reservation_expires_at,created_at,updated_at
      ) values($1,$2,$3,'reserved',now()+interval '1 day',now()-interval '1 minute',now()-interval '1 minute')`,
      [providerRequest, account, person]
    );
    service = new HealthEngagementService(
      new SupabaseHealthEngagementRepository(fixture.db)
    );
  }, 30000);

  afterAll(async () => {
    if (fixture) await fixture.close();
  });

  it('derives and durably materializes only supported factual candidates with exact replay after restart', async () => {
    const state = {
      person: { id: person, displayName: 'SYNTHETIC engagement person' },
      consent: [
        { actorType: 'patient', actorId: person, relationship: 'self', purpose: 'follow_up' as const, status: 'active' as const, expiresAt: null },
        { actorType: 'patient', actorId: person, relationship: 'self', purpose: 'care_coordination' as const, status: 'active' as const, expiresAt: null },
        { actorType: 'patient', actorId: person, relationship: 'self', purpose: 'appointment_booking' as const, status: 'active' as const, expiresAt: null },
        { actorType: 'patient', actorId: person, relationship: 'self', purpose: 'medication_action' as const, status: 'active' as const, expiresAt: null },
      ],
      followUps: [{ id: followUp, status: 'scheduled', scheduledAt: new Date(Date.now() - 60_000).toISOString() }],
      reports: [{ id: report, status: 'completed', verificationStatus: 'unverified' as const, source: 'provider_entered' as const }],
      appointments: [{ id: appointment, status: 'scheduled', scheduledAt: new Date(Date.now() - 60_000).toISOString(), bookingState: null }],
        medicationOccurrences: [{
          id: reminderOccurrence,
          status: 'delivery_pending' as const,
          dueAt: new Date(Date.now() - 60_000).toISOString(),
          ruleStatus: 'active' as const,
          medicationStatus: 'active' as const,
          medicationVerificationStatus: 'verified' as const,
          medicationSource: 'provider_entered' as const,
        }],
      providerRequests: [{
        id: providerRequest,
        state: 'reserved' as const,
        createdAt: new Date(Date.now() - 60_000).toISOString(),
        reservationExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      }],
    };
    const derived = deriveSupportedEngagementCandidates(state, new Date().toISOString());
    expect(derived.map((item) => item.kind)).toEqual([
      'APPOINTMENT_DUE',
      'FOLLOW_UP_DUE',
        'MEDICATION_DUE',
      'REPORT_AVAILABLE',
      'REQUEST_STATUS',
    ]);
    expect(derived.map((item) => item.kind)).not.toEqual(
      expect.arrayContaining([...UNSUPPORTED_ENGAGEMENT_KINDS])
    );
    const materialized = await Promise.all(
      derived.map((input) =>
        service.materialize(actor, {
          ...input,
          commandKey: `engagement-${input.kind}-${randomUUID()}`,
        })
      )
    );
    expect(materialized).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'FOLLOW_UP_DUE', deliveryStatus: 'delivery_pending' }),
        expect.objectContaining({ kind: 'REPORT_AVAILABLE', deliveryStatus: 'delivery_pending' }),
        expect.objectContaining({ kind: 'APPOINTMENT_DUE', deliveryStatus: 'delivery_pending' }),
        expect.objectContaining({ kind: 'MEDICATION_DUE', deliveryStatus: 'delivery_pending' }),
        expect.objectContaining({ kind: 'REQUEST_STATUS', deliveryStatus: 'delivery_pending' }),
      ])
    );
    const replayKey = `engagement-replay-${randomUUID()}`;
    const input = derived.find((item) => item.kind === 'FOLLOW_UP_DUE')!;
    const original = await service.materialize(actor, { ...input, commandKey: replayKey });
    const replay = await service.materialize(actor, { ...input, commandKey: replayKey });
    expect(replay).toEqual({ ...original, replayed: true });
    await fixture.reopen();
    const freshActor = await authorizeAccountAccess(fixture.db, { userId: user });
    const persisted = await service.read(freshActor, person);
    expect(persisted).toHaveLength(5);
    expect(JSON.stringify(persisted)).not.toMatch(/recipient|wamid|transport|message/i);

    await fixture.sql().query(
      "update public.whatsmedi_provider_requests set state='accepted',updated_at=now() where id=$1",
      [providerRequest]
    );
    expect(
      (await service.read(freshActor, person)).find(
        (candidate) => candidate.kind === 'REQUEST_STATUS'
      )
    ).toBeUndefined();
    await fixture.sql().query(
      "update public.whatsmedi_provider_requests set state='reserved',updated_at=now() where id=$1",
      [providerRequest]
    );

    await fixture.sql().query(
      "update public.whatsmedi_follow_ups set status='cancelled' where id=$1",
      [followUp]
    );
    await fixture.sql().query(
      "update public.whatsmedi_appointments set status='completed' where id=$1",
      [appointment]
    );
    await fixture.sql().query(
      "update public.whatsmedi_health_documents set verification_status='superseded' where id=$1",
      [report]
    );
    await fixture.sql().query(
      "update public.whatsmedi_medication_reminder_occurrences set status='cancelled' where id=$1",
      [reminderOccurrence]
    );
    await fixture.sql().query(
      "update public.whatsmedi_provider_requests set state='accepted',updated_at=now() where id=$1",
      [providerRequest]
    );
    // A candidate is not standing outbound authority: cancellation or
    // supersession of its factual source hides it immediately.
    expect(await service.read(freshActor, person)).toEqual([]);
    await fixture.sql().query(
      "update public.whatsmedi_follow_ups set status='scheduled' where id=$1",
      [followUp]
    );
    await fixture.sql().query(
      "update public.whatsmedi_appointments set status='scheduled' where id=$1",
      [appointment]
    );
    await fixture.sql().query(
      "update public.whatsmedi_health_documents set verification_status='unverified' where id=$1",
      [report]
    );
    await fixture.sql().query(
      "update public.whatsmedi_medication_reminder_occurrences set status='delivery_pending' where id=$1",
      [reminderOccurrence]
    );
    await fixture.sql().query(
      "update public.whatsmedi_provider_requests set state='reserved',updated_at=now() where id=$1",
      [providerRequest]
    );
    const audit = await fixture.sql().query<{ count: number }>(
      "select count(*)::int as count from public.whatsmedi_ai_audit where account_id=$1 and action='health_engagement.materialize'",
      [account]
    );
    expect(audit.rows[0].count).toBe(6);
  });

  it('persists snooze/suppression without transport and rejects release after exact consent revocation', async () => {
    const persisted = await service.read(actor, person);
    const reportCandidate = persisted.find((candidate) => candidate.kind === 'REPORT_AVAILABLE')!;
    const snoozed = await service.snooze(actor, {
      personId: person,
      candidateId: reportCandidate.candidateId,
      commandKey: `engagement-snooze-${randomUUID()}`,
      until: new Date(Date.now() + 60_000).toISOString(),
    });
    expect(snoozed.deliveryStatus).toBe('snoozed');
    await fixture.sql().query(
      "update public.whatsmedi_health_engagement_candidates set snoozed_until=now()-interval '1 second' where id=$1",
      [reportCandidate.candidateId]
    );
    const released = await service.releaseSnooze(actor, {
      personId: person,
      candidateId: reportCandidate.candidateId,
      commandKey: `engagement-release-${randomUUID()}`,
    });
    expect(released.deliveryStatus).toBe('delivery_pending');
    const appointmentCandidate = persisted.find((candidate) => candidate.kind === 'APPOINTMENT_DUE')!;
    const suppressed = await service.suppress(actor, {
      personId: person,
      candidateId: appointmentCandidate.candidateId,
      commandKey: `engagement-suppress-${randomUUID()}`,
    });
    expect(suppressed.deliveryStatus).toBe('suppressed');
    await fixture.sql().query(
      "update public.whatsmedi_person_authorizations set status='revoked' where account_id=$1 and person_id=$2 and actor_type='patient' and actor_id=$3 and purpose='care_coordination'",
      [account, person, person]
    );
    await expect(
      service.snooze(actor, {
        personId: person,
        candidateId: reportCandidate.candidateId,
        commandKey: `engagement-revoked-${randomUUID()}`,
        until: new Date(Date.now() + 60_000).toISOString(),
      })
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<HealthEngagementError>);
    const afterRevocation = await service.read(actor, person);
    expect(afterRevocation.find((candidate) => candidate.candidateId === reportCandidate.candidateId)).toBeUndefined();
    await fixture.sql().query(
      "update public.whatsmedi_person_authorizations set status='revoked' where account_id=$1 and person_id=$2 and actor_type='patient' and actor_id=$3 and purpose='medication_action'",
      [account, person, person]
    );
    const afterMedicationRevocation = await service.read(actor, person);
    expect(afterMedicationRevocation.find((candidate) => candidate.kind === 'MEDICATION_DUE')).toBeUndefined();
  });

  it('fails closed for forged actors, cross-tenant attempts and browser RPC execution', async () => {
    await expect(
      service.materialize(actor, {
        personId: person,
        commandKey: `engagement-missing-source-${randomUUID()}`,
        kind: 'FOLLOW_UP_DUE',
        sourceType: 'follow_up',
        sourceId: randomUUID(),
      })
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<HealthEngagementError>);
    await expect(
      service.materialize(actor, {
        personId: person,
        commandKey: `engagement-missing-request-${randomUUID()}`,
        kind: 'REQUEST_STATUS',
        sourceType: 'provider_request',
        sourceId: randomUUID(),
      })
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<HealthEngagementError>);
    await expect(
      service.materialize(
        { accountId: account, userId: user, role: 'owner' } as never,
        {
          personId: person,
          commandKey: `engagement-forged-${randomUUID()}`,
          kind: 'FOLLOW_UP_DUE',
          sourceType: 'follow_up',
          sourceId: followUp,
        }
      )
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<HealthEngagementError>);
    const foreignAccount = randomUUID();
    const foreignUser = randomUUID();
    await fixture.sql().query(
      "insert into auth.users(id,phone,phone_confirmed_at) values($1,'910000000883',now())",
      [foreignUser]
    );
    await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [
      foreignAccount,
      foreignUser,
    ]);
    await fixture.sql().query(
      "insert into profiles(user_id,account_id,account_role) values($1,$2,'owner')",
      [foreignUser, foreignAccount]
    );
    const foreignActor = await authorizeAccountAccess(fixture.db, { userId: foreignUser });
    await expect(
      service.materialize(foreignActor, {
        personId: person,
        commandKey: `engagement-foreign-${randomUUID()}`,
        kind: 'FOLLOW_UP_DUE',
        sourceType: 'follow_up',
        sourceId: followUp,
      })
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<HealthEngagementError>);
    const foreignWrites = await fixture.sql().query<{ count: number }>(
      'select count(*)::int as count from public.whatsmedi_health_engagement_candidates where account_id=$1',
      [foreignAccount]
    );
    expect(foreignWrites.rows[0].count).toBe(0);
    const permissions = await fixture.sql().query<{
      anon: boolean;
      authenticated: boolean;
      service: boolean;
      rls: boolean;
    }>(
      `select
        has_function_privilege('anon','public.whatsmedi_health_engagement_apply(uuid,uuid,text,text,jsonb,text)','execute') anon,
        has_function_privilege('authenticated','public.whatsmedi_health_engagement_apply(uuid,uuid,text,text,jsonb,text)','execute') authenticated,
        has_function_privilege('service_role','public.whatsmedi_health_engagement_apply(uuid,uuid,text,text,jsonb,text)','execute') service,
        (select relrowsecurity from pg_class where oid='public.whatsmedi_health_engagement_candidates'::regclass) rls`
    );
    expect(permissions.rows[0]).toEqual({
      anon: false,
      authenticated: false,
      service: true,
      rls: true,
    });
    await fixture.sql().exec('set role authenticated');
    await expect(
      fixture.sql().query(
        "select public.whatsmedi_health_engagement_apply(gen_random_uuid(),gen_random_uuid(),'forbidden-engagement','materialize','{}'::jsonb,repeat('a',64))"
      )
    ).rejects.toThrow();
    await fixture.sql().exec('reset role');
  });
});
