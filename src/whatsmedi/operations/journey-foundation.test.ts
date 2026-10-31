import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createOperationalDatabase } from './testing/database';
import {
  authorizeAccountAccess,
  type AccountAuthorization,
} from './account-authorization';
import { operate } from './service';
import {
  assertJourneyTransition,
  canTransition,
  JOURNEY_STATES,
} from './journey-state';

describe('canonical journey state machine', () => {
  it('keeps the attribution migration additive and idempotent', async () => {
    const sql = await readFile(
      join(
        process.cwd(),
        'supabase/migrations/20260926140000_whatsmedi_journey_attribution.sql'
      ),
      'utf8'
    );
    expect(sql.toLowerCase()).not.toContain('update public.whatsmedi_journeys');
    expect(sql.toLowerCase()).not.toContain('set not null');
    const fixture = await createOperationalDatabase();
    try {
      await fixture.sql().exec(sql);
      await fixture.sql().exec(sql);
    } finally {
      await fixture.close();
    }
  }, 30000);
  it('allows only the explicit Gate 2 edges and protects CLOSED', () => {
    expect(canTransition('CREATED', 'INTAKE')).toBe(true);
    expect(canTransition('ACTION_PENDING', 'ACTION_COMPLETED')).toBe(true);
    expect(canTransition('ACTION_PENDING', 'ACTION_FAILED')).toBe(true);
    expect(canTransition('ACTION_FAILED', 'FOLLOW_UP_DUE')).toBe(true);
    expect(canTransition('OUTCOME_RECORDED', 'CLOSED')).toBe(true);
    expect(canTransition('CREATED', 'CLOSED')).toBe(false);
    expect(canTransition('CLOSED', 'INTAKE')).toBe(false);
    expect(JOURNEY_STATES).toContain('NEED_IDENTIFIED');
    expect(() => assertJourneyTransition('CREATED', 'ACTION_PENDING')).toThrow(
      /Invalid journey transition/
    );
  });
});

describe('canonical journey persistence on local PostgreSQL', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
  let actor: AccountAuthorization;
  let colleague: AccountAuthorization;
  let outsider: AccountAuthorization;
  const actorIds = { accountId: randomUUID(), userId: randomUUID() };
  const colleagueIds = { accountId: actorIds.accountId, userId: randomUUID() };
  const outsiderIds = { accountId: randomUUID(), userId: randomUUID() };

  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    for (const ids of [actorIds, colleagueIds, outsiderIds])
      await fixture
        .sql()
        .query('insert into auth.users values($1,$2,now())', [
          ids.userId,
          '910000000010',
        ]);
    await fixture
      .sql()
      .query('insert into accounts(id,owner_user_id) values($1,$2),($3,$4)', [
        actorIds.accountId,
        actorIds.userId,
        outsiderIds.accountId,
        outsiderIds.userId,
      ]);
    await fixture.sql().query(
      'insert into profiles values($1,$2,$3),($4,$5,$6),($7,$8,$9)',
      [
        actorIds.userId,
        actorIds.accountId,
        'owner',
        colleagueIds.userId,
        colleagueIds.accountId,
        'agent',
        outsiderIds.userId,
        outsiderIds.accountId,
        'owner',
      ]
    );
    actor = await authorizeAccountAccess(fixture.db, {
      userId: actorIds.userId,
      requestedAccountId: actorIds.accountId,
      minimumRole: 'agent',
    });
    colleague = await authorizeAccountAccess(fixture.db, {
      userId: colleagueIds.userId,
      requestedAccountId: colleagueIds.accountId,
      minimumRole: 'agent',
    });
    outsider = await authorizeAccountAccess(fixture.db, {
      userId: outsiderIds.userId,
      requestedAccountId: outsiderIds.accountId,
      minimumRole: 'agent',
    });
    await operate(fixture.db, actor, randomUUID(), 'provision', {
      displayName: 'SYNTHETIC',
      organisationName: 'SYNTHETIC',
      clinicName: 'SYNTHETIC',
    });
  }, 30000);

  afterAll(async () => {
    if (fixture) await fixture.close();
  });

  it('persists an attributable journey, step, replay, and rejects an illegal jump', async () => {
    const key = randomUUID();
    const payload = { name: 'SYNTHETIC Patient', phone: '910000000222' };
    const created = await operate(fixture.db, actor, key, 'entry', payload);
    expect(await operate(fixture.db, actor, key, 'entry', payload)).toEqual(
      created
    );
    const journeys = (
      await fixture.sql().query<{ n: number }>(
        'select count(*)::int n from whatsmedi_journeys where account_id=$1',
        [actor.accountId]
      )
    ).rows[0].n;
    expect(journeys).toBe(1);
    const journey = (
      await fixture.sql().query<{
        account_id: string;
        person_id: string;
        created_by: string;
        owner_user_id: string;
        state: string;
        created_at: string;
        updated_at: string;
      }>(
        'select account_id, person_id, created_by, owner_user_id, state, created_at, updated_at from whatsmedi_journeys where id=$1',
        [created.journeyId]
      )
    ).rows[0];
    expect(journey).toMatchObject({
      account_id: actor.accountId,
      person_id: created.personId,
      created_by: actor.userId,
      owner_user_id: actor.userId,
      state: 'CREATED',
    });
    expect(journey.created_at).toBeTruthy();
    expect(journey.updated_at).toBeTruthy();
    const step = (
      await fixture.sql().query<{
        step_type: string;
        status: string;
        sequence: number;
        assigned_user_id: string;
      }>(
        'select step_type, status, sequence, assigned_user_id from whatsmedi_journey_steps where journey_id=$1',
        [created.journeyId]
      )
    ).rows[0];
    expect(step).toEqual({
      step_type: 'CREATED',
      status: 'completed',
      sequence: 1,
      assigned_user_id: actor.userId,
    });
    await operate(fixture.db, actor, randomUUID(), 'consent', {
      personId: created.personId,
      purpose: 'care_coordination',
      channel: 'synthetic_fixture',
      evidenceReference: 'fixture-recorded-permission',
    });
    await expect(
      operate(fixture.db, actor, randomUUID(), 'transition', {
        journeyId: created.journeyId,
        state: 'CLOSED',
      })
    ).rejects.toThrow(/transition/i);
    expect(
      (
        await fixture.sql().query<{ state: string }>(
          'select state from whatsmedi_journeys where id=$1',
          [created.journeyId]
        )
      ).rows[0].state
    ).toBe('CREATED');
    await expect(
      operate(fixture.db, outsider, randomUUID(), 'transition', {
        journeyId: created.journeyId,
        state: 'INTAKE',
      })
    ).rejects.toThrow(/entitlement|outside account|denied/i);
    await operate(fixture.db, actor, randomUUID(), 'transition', {
      journeyId: created.journeyId,
      state: 'INTAKE',
      ownerUserId: colleague.userId,
    });
    const moved = (
      await fixture.sql().query<{
        created_by: string;
        owner_user_id: string;
        state: string;
      }>(
        'select created_by, owner_user_id, state from whatsmedi_journeys where id=$1',
        [created.journeyId]
      )
    ).rows[0];
    expect(moved).toEqual({
      created_by: actor.userId,
      owner_user_id: colleague.userId,
      state: 'INTAKE',
    });
    const steps = (
      await fixture.sql().query<{ n: number }>(
        'select count(*)::int n from whatsmedi_journey_steps where journey_id=$1',
        [created.journeyId]
      )
    ).rows[0].n;
    await expect(
      operate(fixture.db, actor, randomUUID(), 'transition', {
        journeyId: created.journeyId,
        state: 'INTAKE',
      })
    ).rejects.toThrow(/transition/i);
    expect(
      (
        await fixture.sql().query<{ n: number }>(
          'select count(*)::int n from whatsmedi_journey_steps where journey_id=$1',
          [created.journeyId]
        )
      ).rows[0].n
    ).toBe(steps);
  });
});
