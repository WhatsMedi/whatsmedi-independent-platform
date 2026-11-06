import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { PersonId } from '../identity/types';
import { authorizeAccountAccess } from '../operations/account-authorization';
import { operate } from '../operations/service';
import { createOperationalDatabase } from '../operations/testing/database';
import { SupabaseHealthContextRepository } from '../health-context/supabase-repository';
import { HealthContextAccessError } from '../health-context/service';
import { HealthOSService } from './service';
import { SupabaseHealthOSRepository } from './supabase-repository';
import {
  CaregiverAuthorityError,
  CaregiverAuthorityService,
} from './caregiver-authority';
import { SupabaseCaregiverAuthorityRepository } from './supabase-caregiver-authority-repository';
import { CaregiverReadService } from './caregiver-read';
import { MedicationReminderService } from './medication-reminders';
import { SupabaseMedicationReminderRepository } from './supabase-medication-reminder-repository';

describe('Caregiver read adapter (local PostgreSQL)', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
  let account: string;
  let ownerUser: string;
  let caregiverUser: string;
  let owner: Awaited<ReturnType<typeof authorizeAccountAccess>>;
  let caregiver: Awaited<ReturnType<typeof authorizeAccountAccess>>;
  let person: PersonId;
  let secondPerson: PersonId;
  let reader: CaregiverReadService;
  let authority: CaregiverAuthorityService;
  let primaryGrantId: string;

  async function addViewer(phone: string) {
    const user = randomUUID();
    await fixture.sql().query(
      "insert into auth.users(id,phone,phone_confirmed_at) values($1,$2,now())",
      [user, phone]
    );
    await fixture.sql().query(
      "insert into profiles(user_id,account_id,account_role) values($1,$2,'viewer')",
      [user, account]
    );
    return {
      user,
      authorization: await authorizeAccountAccess(fixture.db, {
        userId: user,
        minimumRole: 'viewer',
      }),
    };
  }

  async function inviteAndAccept(
    caregiverUserId: string,
    caregiverAuthorization: Awaited<ReturnType<typeof authorizeAccountAccess>>,
    permissions: readonly (
      | 'VIEW_HEALTH_RECORDS'
      | 'VIEW_REPORTS'
      | 'MANAGE_REMINDERS'
    )[],
    expiresAt?: string
  ) {
    const invitation = await authority.invite(owner, {
      personId: person,
      commandKey: `caregiver-read-invite-${randomUUID()}`,
      caregiverUserId,
      permissions,
      expiresAt,
    });
    return authority.accept(caregiverAuthorization, {
      personId: person,
      commandKey: `caregiver-read-accept-${randomUUID()}`,
      grantId: invitation.grantId,
    });
  }

  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    for (const migration of [
      '20261103112247_health_os_reconciliation.sql',
      '20261105010000_caregiver_authority.sql',
      '20261105020000_whatsmedi_medication_reminders.sql',
    ]) {
      await fixture.sql().exec(
        await readFile(`supabase/migrations/${migration}`, 'utf8')
      );
    }
    account = randomUUID();
    ownerUser = randomUUID();
    caregiverUser = randomUUID();
    await fixture.sql().query(
      "insert into auth.users(id,phone,phone_confirmed_at) values($1,'910000004001',now()),($2,'910000004002',now())",
      [ownerUser, caregiverUser]
    );
    await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [
      account,
      ownerUser,
    ]);
    await fixture.sql().query(
      "insert into profiles(user_id,account_id,account_role) values($1,$3,'owner'),($2,$3,'viewer')",
      [ownerUser, caregiverUser, account]
    );
    owner = await authorizeAccountAccess(fixture.db, { userId: ownerUser });
    caregiver = await authorizeAccountAccess(fixture.db, {
      userId: caregiverUser,
      minimumRole: 'viewer',
    });
    await operate(fixture.db, owner, randomUUID(), 'provision', {
      displayName: 'SYNTHETIC caregiver reader provider',
      organisationName: 'SYNTHETIC caregiver reader organisation',
      clinicName: 'SYNTHETIC caregiver reader clinic',
    });
    const entry = await operate(fixture.db, owner, randomUUID(), 'entry', {
      name: 'SYNTHETIC caregiver reader subject',
      phone: '910000004003',
    });
    person = entry.personId as PersonId;
    const otherEntry = await operate(fixture.db, owner, randomUUID(), 'entry', {
      name: 'SYNTHETIC unrelated subject',
      phone: '910000004004',
    });
    secondPerson = otherEntry.personId as PersonId;
    await operate(fixture.db, owner, randomUUID(), 'consent', {
      personId: person,
      purpose: 'care_coordination',
      channel: 'synthetic_local_fixture',
      evidenceReference: 'synthetic-caregiver-read',
    });
    await operate(fixture.db, owner, randomUUID(), 'consent', {
      personId: person,
      purpose: 'medication_action',
      channel: 'synthetic_local_fixture',
      evidenceReference: 'synthetic-caregiver-reminders',
    });
    await fixture.sql().query(
      `insert into public.whatsmedi_person_authorizations(
        account_id,person_id,actor_type,actor_id,purpose,relationship
      ) values($1,$2,'patient',$3,'medication_action','self')`,
      [account, person, person]
    );
    const health = new HealthOSService(new SupabaseHealthOSRepository(fixture.db));
    for (const [domain, status, displayText] of [
      ['condition', 'active', 'SYNTHETIC health record'],
      ['document', 'completed', 'SYNTHETIC report evidence'],
    ] as const) {
      await health.record(owner, {
        personId: person,
        purpose: 'care_coordination',
        ingestKey: `caregiver-read-health-${randomUUID()}`,
        eventType: 'recorded',
        source: 'self_reported',
        timestamp: new Date().toISOString(),
        change: { kind: 'create', domain, status, displayText },
      });
    }
    const medicationId = randomUUID();
    await fixture.sql().query(
      `insert into public.whatsmedi_health_medications(
        id,account_id,person_id,medication_name,status,source,source_reference,verification_status,recorded_by
      ) values($1,$2,$3,'SYNTHETIC caregiver reminder medication','active','provider_entered','synthetic-caregiver-reminder','verified',$4)`,
      [medicationId, account, person, ownerUser]
    );
    const reminderRepository = new SupabaseMedicationReminderRepository(fixture.db);
    await new MedicationReminderService(reminderRepository).create(owner, {
      personId: person,
      commandKey: `caregiver-read-reminder-${randomUUID()}`,
      medicationId,
      scheduleSource: 'user_confirmed',
      scheduleReference: 'synthetic confirmed reminder schedule',
      localTime: '09:00',
      timezone: 'Asia/Kolkata',
      startDate: '2026-11-05',
    });
    authority = new CaregiverAuthorityService(
      new SupabaseCaregiverAuthorityRepository(fixture.db)
    );
    reader = new CaregiverReadService(
      authority,
      new SupabaseHealthContextRepository(fixture.db),
      reminderRepository
    );
    const accepted = await inviteAndAccept(caregiverUser, caregiver, [
      'VIEW_HEALTH_RECORDS',
      'VIEW_REPORTS',
      'MANAGE_REMINDERS',
    ]);
    primaryGrantId = accepted.grantId;
  }, 30000);

  afterAll(async () => {
    if (fixture) await fixture.close();
  });

  it('maps an accepted scoped grant to records, report-only evidence, and reminder readback after restart', async () => {
    await fixture.reopen();
    const freshCaregiver = await authorizeAccountAccess(fixture.db, {
      userId: caregiverUser,
      minimumRole: 'viewer',
    });
    const records = await reader.readHealthRecords(freshCaregiver, person);
    expect(records.items.map((item) => item.domain)).toEqual(
      expect.arrayContaining(['condition', 'document'])
    );
    const reports = await reader.readReports(freshCaregiver, person);
    expect(reports.items).toEqual([expect.objectContaining({ domain: 'document' })]);
    const reminders = await reader.readMedicationReminders(freshCaregiver, person);
    expect(reminders.rules).toEqual([
      expect.objectContaining({ status: 'active', localTime: '09:00' }),
    ]);
    const audit = await fixture.sql().query<{ action: string }>(
      "select action from public.whatsmedi_ai_audit where account_id=$1 and action='medication_reminder.caregiver_read'",
      [account]
    );
    expect(audit.rows).toHaveLength(1);
  });

  it('denies missing scope, unrelated subject, expired/revoked grant and foreign tenant with no read effect', async () => {
    const limited = await addViewer('910000004005');
    await inviteAndAccept(limited.user, limited.authorization, ['VIEW_REPORTS']);
    await expect(reader.readReports(limited.authorization, person)).resolves.toBeDefined();
    await expect(
      reader.readHealthRecords(limited.authorization, person)
    ).rejects.toBeInstanceOf(HealthContextAccessError);
    await expect(
      reader.readMedicationReminders(limited.authorization, person)
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);
    await expect(
      reader.readReports(caregiver, secondPerson)
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);

    const expired = await addViewer('910000004006');
    await fixture.sql().query(
      `insert into public.whatsmedi_caregiver_grants(
        account_id,person_id,caregiver_user_id,grantor_user_id,permissions,status,accepted_at,created_at,expires_at
      ) values($1,$2,$3,$4,array['VIEW_REPORTS'],'active',now()-interval '2 days',now()-interval '2 days',now()-interval '1 day')`,
      [account, person, expired.user, ownerUser]
    );
    await expect(
      reader.readReports(expired.authorization, person)
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);

    await authority.revoke(owner, {
      personId: person,
      commandKey: `caregiver-read-revoke-${randomUUID()}`,
      grantId: primaryGrantId,
      reason: 'Synthetic subject revoked caregiver access.',
    });
    await expect(
      reader.readHealthRecords(caregiver, person)
    ).rejects.toBeInstanceOf(HealthContextAccessError);
    await expect(
      reader.readReports(caregiver, person)
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);
    await expect(
      reader.readMedicationReminders(caregiver, person)
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);

    const foreignAccount = randomUUID();
    const foreignUser = randomUUID();
    await fixture.sql().query(
      "insert into auth.users(id,phone,phone_confirmed_at) values($1,'910000004007',now())",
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
    const foreignOwner = await authorizeAccountAccess(fixture.db, { userId: foreignUser });
    await operate(fixture.db, foreignOwner, randomUUID(), 'provision', {
      displayName: 'SYNTHETIC foreign caregiver provider',
      organisationName: 'SYNTHETIC foreign caregiver organisation',
      clinicName: 'SYNTHETIC foreign caregiver clinic',
    });
    const foreignPerson = await operate(fixture.db, foreignOwner, randomUUID(), 'entry', {
      name: 'SYNTHETIC foreign subject',
      phone: '910000004008',
    });
    await expect(
      reader.readReports(limited.authorization, foreignPerson.personId as PersonId)
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);
    const foreignReads = await fixture.sql().query<{ count: number }>(
      "select count(*)::int as count from public.whatsmedi_ai_audit where account_id=$1 and action='medication_reminder.caregiver_read'",
      [foreignAccount]
    );
    expect(foreignReads.rows[0].count).toBe(0);
  });
});
