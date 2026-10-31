import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createOperationalDatabase } from './testing/database';
import { generateApiKey } from '@/lib/api-keys/keys';
const boundary = vi.hoisted(() => ({ db: null as SupabaseClient | null }));
vi.mock('@/lib/flows/admin-client', () => ({
  supabaseAdmin: () => boundary.db!,
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: null }, error: null }) },
  }),
}));
import { POST as actions } from '@/app/api/v1/crm/actions/route';
import { POST as appointments } from '@/app/api/v1/crm/appointments/route';
import { POST as followUps } from '@/app/api/v1/crm/follow-ups/route';
import { POST as outcomes } from '@/app/api/v1/crm/outcomes/route';
import { POST as journeys } from '@/app/api/v1/crm/journeys/route';
import { POST as provision } from '@/app/api/provider/provision/route';
describe('Gate 2 production route boundaries with real SQL and hashed API credentials', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
  const accountId = randomUUID(),
    userId = randomUUID(),
    contactId = randomUUID(),
    foreignContact = randomUUID(),
    otherAccount = randomUUID();
  const key = generateApiKey(),
    unscoped = generateApiKey();
  const request = (
    body: Record<string, unknown>,
    token: string | null = key.plaintext
  ) =>
    new Request('http://localhost/api/v1/crm/actions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    boundary.db = fixture.db;
    await fixture
      .sql()
      .query("insert into auth.users values($1,'919988771100',now())", [
        userId,
      ]);
    await fixture
      .sql()
      .query('insert into accounts(id,owner_user_id) values($1,$2),($3,$2)', [
        accountId,
        userId,
        otherAccount,
      ]);
    await fixture
      .sql()
      .query("insert into profiles values($1,$2,'owner')", [userId, accountId]);
    await fixture
      .sql()
      .query(
        "insert into contacts(id,account_id,user_id,name,phone) values($1,$2,$3,'SYNTHETIC','919988771101'),($4,$5,$3,'SYNTHETIC other','919988771102')",
        [contactId, accountId, userId, foreignContact, otherAccount]
      );
    await fixture
      .sql()
      .exec(
        'create table api_keys(id uuid,account_id uuid,created_by uuid,name text,key_hash text,scopes text[],expires_at timestamptz,revoked_at timestamptz,last_used_at timestamptz)'
      );
    for (const credential of [key, unscoped])
      await fixture
        .sql()
        .query(
          "insert into api_keys(id,account_id,created_by,name,key_hash,scopes) values($1,$2,$3,'synthetic',$4,$5)",
          [
            randomUUID(),
            accountId,
            userId,
            credential.hash,
            credential === key ? ['crm:write', 'crm:read'] : [],
          ]
        );
  }, 30000);
  afterAll(async () => {
    if (fixture) await fixture.close();
  });
  it.each([
    ['actions', actions],
    ['appointments', appointments],
    ['follow-ups', followUps],
    ['outcomes', outcomes],
  ] as const)('%s rejects unauthenticated writes', async (_name, handler) => {
    expect((await handler(request({}, null))).status).toBe(401);
  });
  it('requires scope and denies body-account and foreign-resource attacks', async () => {
    expect((await actions(request({}, unscoped.plaintext))).status).toBe(403);
    expect((await actions(request({ account_id: otherAccount }))).status).toBe(
      403
    );
    expect(
      (
        await actions(
          request({
            account_id: accountId,
            contact_id: foreignContact,
            action_type: 'follow_up',
            title: 'bad',
          })
        )
      ).status
    ).toBe(403);
  });
  it('rechecks membership after the API key creator is downgraded', async () => {
    await fixture
      .sql()
      .query("update profiles set account_role='viewer' where user_id=$1", [
        userId,
      ]);
    expect((await actions(request({}))).status).toBe(403);
    await fixture
      .sql()
      .query("update profiles set account_role='owner' where user_id=$1", [
        userId,
      ]);
  });
  it('executes the authenticated legacy transaction chain and atomic outcome/task update', async () => {
    const actionResponse = await actions(
      request({
        account_id: accountId,
        contact_id: contactId,
        action_type: 'follow_up',
        title: 'SYNTHETIC task',
      })
    );
    expect(actionResponse.status).toBe(201);
    const action = (await actionResponse.json()).data;
    const appointmentResponse = await appointments(
      request({
        accountId,
        contactId,
        appointmentType: 'synthetic',
        scheduledAt: '2026-10-01T10:00:00Z',
      })
    );
    expect(appointmentResponse.status).toBe(201);
    const appointment = (await appointmentResponse.json()).data;
    const followResponse = await followUps(
      request({
        accountId,
        contactId,
        appointmentId: appointment.id,
        crmActionId: action.id,
        followUpType: 'synthetic',
        scheduledAt: '2026-10-02T10:00:00Z',
      })
    );
    expect(followResponse.status).toBe(201);
    const follow = (await followResponse.json()).data;
    const outcomeResponse = await outcomes(
      request({
        accountId,
        contactId,
        appointmentId: appointment.id,
        followUpId: follow.id,
        crmActionId: action.id,
        outcomeType: 'synthetic',
        result: 'completed',
      })
    );
    expect(outcomeResponse.status).toBe(201);
    expect((await outcomeResponse.json()).crmAction.status).toBe('completed');
    expect(
      (
        await fixture
          .sql()
          .query<{ status: string }>(
            'select status from whatsmedi_crm_actions where id=$1',
            [action.id]
          )
      ).rows[0].status
    ).toBe('completed');
  });
  it('authenticated provider provisioning and patient entry reach production SQL commands', async () => {
    const response = await provision(
      request({
        displayName: 'SYNTHETIC',
        organisationName: 'SYNTHETIC',
        clinicName: 'SYNTHETIC',
        providerType: 'PHARMACY',
        channel: 'web',
      })
    );
    expect(response.status).toBe(200);
    const entry = await journeys(
      request({
        operation: 'entry',
        payload: { name: 'SYNTHETIC patient', phone: '919988771103' },
      })
    );
    expect(entry.status).toBe(200);
    expect((await entry.json()).data.journeyId).toBeTruthy();
  });
});
