import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { PersonId } from '../identity/types';
import { authorizeAccountAccess } from '../operations/account-authorization';
import { operate } from '../operations/service';
import { createOperationalDatabase } from '../operations/testing/database';
import {
  CaregiverAuthorityError,
  CaregiverAuthorityService,
} from './caregiver-authority';
import { SupabaseCaregiverAuthorityRepository } from './supabase-caregiver-authority-repository';

describe('Caregiver authority (local PostgreSQL)', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
  let service: CaregiverAuthorityService;
  let account: string;
  let ownerUser: string;
  let owner: Awaited<ReturnType<typeof authorizeAccountAccess>>;
  let caregiverUser: string;
  let caregiver: Awaited<ReturnType<typeof authorizeAccountAccess>>;
  let person: PersonId;
  let secondPerson: PersonId;

  async function makePerson(label: string) {
    const entry = await operate(fixture.db, owner, randomUUID(), 'entry', {
      name: `SYNTHETIC ${label}`,
      phone: `910${Math.floor(Math.random() * 1_000_000_000)
        .toString()
        .padStart(9, '0')}`,
    });
    return entry.personId as PersonId;
  }

  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    await fixture
      .sql()
      .exec(
        await readFile(
          'supabase/migrations/20261105010000_caregiver_authority.sql',
          'utf8'
        )
      );
    account = randomUUID();
    ownerUser = randomUUID();
    caregiverUser = randomUUID();
    await fixture
      .sql()
      .query(
        "insert into auth.users(id,phone,phone_confirmed_at) values($1,'910000001001',now()),($2,'910000001002',now())",
        [ownerUser, caregiverUser]
      );
    await fixture
      .sql()
      .query('insert into accounts(id,owner_user_id) values($1,$2)', [
        account,
        ownerUser,
      ]);
    await fixture
      .sql()
      .query(
        "insert into profiles(user_id,account_id,account_role) values($1,$3,'owner'),($2,$3,'viewer')",
        [ownerUser, caregiverUser, account]
      );
    owner = await authorizeAccountAccess(fixture.db, { userId: ownerUser });
    caregiver = await authorizeAccountAccess(fixture.db, {
      userId: caregiverUser,
      minimumRole: 'viewer',
    });
    await operate(fixture.db, owner, randomUUID(), 'provision', {
      displayName: 'SYNTHETIC caregiver authority provider',
      organisationName: 'SYNTHETIC caregiver authority organisation',
      clinicName: 'SYNTHETIC caregiver authority clinic',
    });
    person = await makePerson('caregiver subject');
    secondPerson = await makePerson('unrelated family member');
    service = new CaregiverAuthorityService(
      new SupabaseCaregiverAuthorityRepository(fixture.db)
    );
  }, 30000);

  afterAll(async () => {
    if (fixture) await fixture.close();
  });

  it('requires an owner, preserves exact invitation replay, and grants only accepted explicit scopes', async () => {
    await expect(
      service.invite(owner, {
        personId: person,
        commandKey: `caregiver-self-${randomUUID()}`,
        caregiverUserId: ownerUser,
        permissions: ['VIEW_REPORTS'],
      })
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);
    await expect(
      service.invite(caregiver, {
        personId: person,
        commandKey: `caregiver-non-owner-${randomUUID()}`,
        caregiverUserId: randomUUID(),
        permissions: ['VIEW_REPORTS'],
      })
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);

    const commandKey = `caregiver-invite-${randomUUID()}`;
    const input = {
      personId: person,
      commandKey,
      caregiverUserId: caregiverUser,
      permissions: ['VIEW_REPORTS', 'MANAGE_REMINDERS'] as const,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };
    const invited = await service.invite(owner, input);
    expect(invited).toMatchObject({ status: 'pending', replayed: false });
    const replay = await service.invite(owner, input);
    expect(replay).toEqual({ ...invited, replayed: true });

    await expect(
      service.assertScope(caregiver, person, 'VIEW_REPORTS')
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);
    await expect(
      service.accept(owner, {
        personId: person,
        commandKey: `caregiver-forged-accept-${randomUUID()}`,
        grantId: invited.grantId,
      })
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);

    const accepted = await service.accept(caregiver, {
      personId: person,
      commandKey: `caregiver-accept-${randomUUID()}`,
      grantId: invited.grantId,
    });
    expect(accepted).toMatchObject({ status: 'active', replayed: false });
    await expect(service.assertScope(caregiver, person, 'VIEW_REPORTS')).resolves.toBeUndefined();
    await expect(service.assertScope(caregiver, person, 'MANAGE_REMINDERS')).resolves.toBeUndefined();
    await expect(
      service.assertScope(caregiver, person, 'VIEW_HEALTH_RECORDS')
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);
  });

  it('survives restart but denies unrelated-family, expired and revoked access immediately', async () => {
    await fixture.reopen();
    const freshCaregiver = await authorizeAccountAccess(fixture.db, {
      userId: caregiverUser,
      minimumRole: 'viewer',
    });
    await expect(
      service.assertScope(freshCaregiver, person, 'MANAGE_REMINDERS')
    ).resolves.toBeUndefined();
    await expect(
      service.assertScope(freshCaregiver, secondPerson, 'MANAGE_REMINDERS')
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);

    const foreignAccount = randomUUID();
    const foreignUser = randomUUID();
    await fixture
      .sql()
      .query(
        "insert into auth.users(id,phone,phone_confirmed_at) values($1,'910000001004',now())",
        [foreignUser]
      );
    await fixture
      .sql()
      .query('insert into accounts(id,owner_user_id) values($1,$2)', [
        foreignAccount,
        foreignUser,
      ]);
    await fixture
      .sql()
      .query(
        "insert into profiles(user_id,account_id,account_role) values($1,$2,'owner')",
        [foreignUser, foreignAccount]
      );
    const foreignOwner = await authorizeAccountAccess(fixture.db, {
      userId: foreignUser,
    });
    await operate(fixture.db, foreignOwner, randomUUID(), 'provision', {
      displayName: 'SYNTHETIC foreign caregiver provider',
      organisationName: 'SYNTHETIC foreign caregiver organisation',
      clinicName: 'SYNTHETIC foreign caregiver clinic',
    });
    const foreignEntry = await operate(
      fixture.db,
      foreignOwner,
      randomUUID(),
      'entry',
      { name: 'SYNTHETIC foreign person', phone: '910000001005' }
    );
    await expect(
      service.assertScope(
        freshCaregiver,
        foreignEntry.personId as PersonId,
        'VIEW_REPORTS'
      )
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);
    const foreignEffects = await fixture.sql().query<{ count: number }>(
      'select count(*)::int as count from public.whatsmedi_caregiver_grants where account_id=$1',
      [foreignAccount]
    );
    expect(foreignEffects.rows[0].count).toBe(0);

    const expiring = await service.invite(owner, {
      personId: secondPerson,
      commandKey: `caregiver-expiring-invite-${randomUUID()}`,
      caregiverUserId: caregiverUser,
      permissions: ['VIEW_REQUEST_STATUS'],
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    await service.accept(freshCaregiver, {
      personId: secondPerson,
      commandKey: `caregiver-expiring-accept-${randomUUID()}`,
      grantId: expiring.grantId,
    });
    const expiredActorUser = randomUUID();
    await fixture
      .sql()
      .query(
        "insert into auth.users(id,phone,phone_confirmed_at) values($1,'910000001003',now())",
        [expiredActorUser]
      );
    await fixture
      .sql()
      .query(
        "insert into profiles(user_id,account_id,account_role) values($1,$2,'viewer')",
        [expiredActorUser, account]
      );
    await fixture
      .sql()
      .query(
        "insert into public.whatsmedi_caregiver_grants(account_id,person_id,caregiver_user_id,grantor_user_id,permissions,status,accepted_at,created_at,expires_at) values($1,$2,$3,$4,array['VIEW_REPORTS'],'active',now()-interval '2 days',now()-interval '2 days',now()-interval '1 day')",
        [account, secondPerson, expiredActorUser, ownerUser]
      );
    const expiredActor = await authorizeAccountAccess(fixture.db, {
      userId: expiredActorUser,
      minimumRole: 'viewer',
    });
    await expect(
      service.assertScope(expiredActor, secondPerson, 'VIEW_REPORTS')
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);

    await fixture
      .sql()
      .query(
        "update public.whatsmedi_person_accounts set status='inactive' where account_id=$1 and person_id=$2",
        [account, secondPerson]
      );
    await expect(
      service.assertScope(freshCaregiver, secondPerson, 'VIEW_REQUEST_STATUS')
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);

    const active = await fixture.sql().query<{ id: string }>(
      "select id from public.whatsmedi_caregiver_grants where account_id=$1 and person_id=$2 and caregiver_user_id=$3 and status='active' and expires_at>now() order by created_at limit 1",
      [account, person, caregiverUser]
    );
    const revoked = await service.revoke(owner, {
      personId: person,
      commandKey: `caregiver-revoke-${randomUUID()}`,
      grantId: active.rows[0].id,
      reason: 'Synthetic subject withdrew caregiver access.',
    });
    expect(revoked).toMatchObject({ status: 'revoked' });
    await expect(
      service.assertScope(freshCaregiver, person, 'MANAGE_REMINDERS')
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);
    const audit = await fixture.sql().query<{ action: string }>(
      "select action from public.whatsmedi_ai_audit where account_id=$1 and action like 'caregiver.%' order by created_at",
      [account]
    );
    expect(audit.rows.map((row) => row.action)).toEqual(
      expect.arrayContaining(['caregiver.invite', 'caregiver.accept', 'caregiver.revoke'])
    );
  });

  it('keeps lifecycle data and RPCs server-only', async () => {
    for (const table of [
      'whatsmedi_caregiver_grants',
      'whatsmedi_caregiver_commands',
    ]) {
      const result = await fixture.sql().query<{
        rls: boolean;
        anonSelect: boolean;
        authenticatedWrite: boolean;
      }>(
        `select c.relrowsecurity rls,
          has_table_privilege('anon','public.${table}','select') "anonSelect",
          has_table_privilege('authenticated','public.${table}','insert') "authenticatedWrite"
         from pg_class c where c.oid='public.${table}'::regclass`
      );
      expect(result.rows[0], table).toEqual({
        rls: true,
        anonSelect: false,
        authenticatedWrite: false,
      });
    }
    const grants = await fixture.sql().query<{
      anon: boolean;
      authenticated: boolean;
      service: boolean;
    }>(
      "select has_function_privilege('anon','public.whatsmedi_caregiver_apply(uuid,uuid,text,text,jsonb,text)','execute') anon, has_function_privilege('authenticated','public.whatsmedi_caregiver_apply(uuid,uuid,text,text,jsonb,text)','execute') authenticated, has_function_privilege('service_role','public.whatsmedi_caregiver_apply(uuid,uuid,text,text,jsonb,text)','execute') service"
    );
    expect(grants.rows[0]).toEqual({ anon: false, authenticated: false, service: true });
  });

  it('denies foreign-account or expired acceptance and blocks permission escalation', async () => {
    const pending = await service.invite(owner, {
      personId: person,
      commandKey: `caregiver-foreign-accept-invite-${randomUUID()}`,
      caregiverUserId: caregiverUser,
      permissions: ['VIEW_REPORTS'],
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });

    const foreignAccount = randomUUID();
    const foreignUser = randomUUID();
    await fixture.sql().query(
      "insert into auth.users(id,phone,phone_confirmed_at) values($1,'910000001006',now())",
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
    const foreignActor = await authorizeAccountAccess(fixture.db, {
      userId: foreignUser,
    });
    await expect(
      service.accept(foreignActor, {
        personId: person,
        commandKey: `caregiver-foreign-accept-${randomUUID()}`,
        grantId: pending.grantId,
      })
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);

    const expiredPerson = await makePerson('expired invite subject');
    const expired = await service.invite(owner, {
      personId: expiredPerson,
      commandKey: `caregiver-expired-invite-${randomUUID()}`,
      caregiverUserId: caregiverUser,
      permissions: ['VIEW_REQUEST_STATUS'],
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    await fixture.sql().query(
      "update public.whatsmedi_caregiver_grants set expires_at=created_at+interval '1 second' where id=$1",
      [expired.grantId]
    );
    await new Promise((resolve) => setTimeout(resolve, 1_100));
    await expect(
      service.accept(caregiver, {
        personId: expiredPerson,
        commandKey: `caregiver-expired-accept-${randomUUID()}`,
        grantId: expired.grantId,
      })
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);

    const immutablePerson = await makePerson('immutable grant subject');
    const active = await service.invite(owner, {
      personId: immutablePerson,
      commandKey: `caregiver-immutable-grant-invite-${randomUUID()}`,
      caregiverUserId: caregiverUser,
      permissions: ['VIEW_REPORTS'],
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    const accepted = await service.accept(caregiver, {
      personId: immutablePerson,
      commandKey: `caregiver-immutable-grant-accept-${randomUUID()}`,
      grantId: active.grantId,
    });
    await expect(
      service.revoke(caregiver, {
        personId: immutablePerson,
        commandKey: `caregiver-non-owner-revoke-${randomUUID()}`,
        grantId: accepted.grantId,
        reason: 'A caregiver cannot revoke or transfer owner authority.',
      })
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);
    await expect(
      fixture.sql().query(
        "update public.whatsmedi_caregiver_grants set permissions=array['VIEW_HEALTH_RECORDS','VIEW_REPORTS'] where id=$1",
        [accepted.grantId]
      )
    ).rejects.toThrow(/immutable/i);
    await expect(
      service.assertScope(caregiver, immutablePerson, 'VIEW_HEALTH_RECORDS')
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<CaregiverAuthorityError>);
  });
});
