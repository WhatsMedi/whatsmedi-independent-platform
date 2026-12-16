import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { generateApiKey } from '@/lib/api-keys/keys';
import { createOperationalDatabase } from './testing/database';
import { authorizeAccountAccess } from './account-authorization';
import { operate } from './service';
import { POST as actions } from '@/app/api/v1/crm/actions/route';

const boundary = vi.hoisted(() => ({ db: null as SupabaseClient | null }));
vi.mock('@/lib/flows/admin-client', () => ({
  supabaseAdmin: () => boundary.db!,
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: null }, error: null }) },
  }),
}));

describe('Gate 2 account authorization — membership decides the account', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
  const accountId = randomUUID();
  const otherAccount = randomUUID();
  const ownerId = randomUUID();
  const agentId = randomUUID();
  const viewerId = randomUUID();
  const strangerId = randomUUID();
  const contactId = randomUUID();
  const ownerKey = generateApiKey();
  const agentKey = generateApiKey();
  const viewerKey = generateApiKey();
  const strangerKey = generateApiKey();

  const request = (
    body: Record<string, unknown>,
    token: string | null
  ) =>
    new Request('http://localhost/api/v1/crm/actions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });

  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    boundary.db = fixture.db;
    for (const userId of [ownerId, agentId, viewerId, strangerId])
      await fixture
        .sql()
        .query('insert into auth.users values($1,$2,now())', [
          userId,
          '910000000001',
        ]);
    await fixture
      .sql()
      .query('insert into accounts(id,owner_user_id) values($1,$2),($3,$4)', [
        accountId,
        ownerId,
        otherAccount,
        strangerId,
      ]);
    await fixture.sql().query(
      'insert into profiles values($1,$2,$3),($4,$5,$6),($7,$8,$9),($10,$11,$12)',
      [
        ownerId,
        accountId,
        'owner',
        agentId,
        accountId,
        'agent',
        viewerId,
        accountId,
        'viewer',
        strangerId,
        otherAccount,
        'owner',
      ]
    );
    await fixture.sql().query(
      "insert into contacts(id,account_id,user_id,name,phone) values($1,$2,$3,'SYNTHETIC','910000000099')",
      [contactId, accountId, ownerId]
    );
    await fixture
      .sql()
      .exec(
        'create table api_keys(id uuid,account_id uuid,created_by uuid,name text,key_hash text,scopes text[],expires_at timestamptz,revoked_at timestamptz,last_used_at timestamptz)'
      );
    for (const [credential, userId, scopes] of [
      [ownerKey, ownerId, ['crm:write']],
      [agentKey, agentId, ['crm:write']],
      [viewerKey, viewerId, ['crm:write']],
      [strangerKey, strangerId, ['crm:write']],
    ] as const)
      await fixture.sql().query(
        "insert into api_keys(id,account_id,created_by,name,key_hash,scopes) values($1,$2,$3,'synthetic',$4,$5)",
        [
          randomUUID(),
          userId === strangerId ? otherAccount : accountId,
          userId,
          credential.hash,
          scopes,
        ]
      );
  }, 30000);

  afterAll(async () => {
    if (fixture) await fixture.close();
  });

  it('lets an authenticated member perform a permitted account write', async () => {
    const authorization = await authorizeAccountAccess(fixture.db, {
      userId: agentId,
      requestedAccountId: accountId,
      minimumRole: 'agent',
    });
    const response = await actions(
      request(
        {
          accountId,
          contact_id: contactId,
          action_type: 'follow_up',
          title: 'SYNTHETIC authorized task',
        },
        agentKey.plaintext
      )
    );
    expect(response.status).toBe(201);
    const row = (
      await fixture.sql().query<{ account_id: string; owner_user_id: string }>(
        'select account_id, owner_user_id from whatsmedi_crm_actions where title=$1',
        ['SYNTHETIC authorized task']
      )
    ).rows[0];
    expect(row.account_id).toBe(authorization.accountId);
    expect(row.owner_user_id).toBe(agentId);
  });

  it('keeps issued account and role authority immutable at runtime', async () => {
    const authority = await authorizeAccountAccess(fixture.db, {
      userId: agentId, requestedAccountId: accountId, minimumRole: 'agent',
    });
    expect(Object.isFrozen(authority)).toBe(true);
    expect(Reflect.set(authority, 'accountId', otherAccount)).toBe(false);
    expect(Reflect.set(authority, 'role', 'owner')).toBe(false);
    expect(Reflect.set(authority, 'userId', ownerId)).toBe(false);
    expect(authority).toEqual({ accountId, userId: agentId, role: 'agent' });
  });

  it('denies an unauthenticated actor', async () => {
    expect((await actions(request({}, null))).status).toBe(401);
    await expect(
      authorizeAccountAccess(fixture.db, { userId: null, minimumRole: 'agent' })
    ).rejects.toThrow(/Authenticated actor required/);
  });

  it('denies an authenticated actor without account membership', async () => {
    const orphan = randomUUID();
    await fixture
      .sql()
      .query('insert into auth.users values($1,$2,now())', [orphan, '910000000002']);
    const key = generateApiKey();
    await fixture.sql().query(
      "insert into api_keys(id,account_id,created_by,name,key_hash,scopes) values($1,$2,$3,'synthetic',$4,$5)",
      [randomUUID(), accountId, orphan, key.hash, ['crm:write']]
    );
    expect((await actions(request({ contact_id: contactId }, key.plaintext))).status).toBe(
      403
    );
    await expect(
      authorizeAccountAccess(fixture.db, {
        userId: orphan,
        requestedAccountId: accountId,
        minimumRole: 'agent',
      })
    ).rejects.toThrow(/membership/i);
  });

  it('denies cross-account access even when the caller knows the account id', async () => {
    await expect(
      authorizeAccountAccess(fixture.db, {
        userId: ownerId,
        requestedAccountId: otherAccount,
        minimumRole: 'agent',
      })
    ).rejects.toThrow(/Cross-account/);
    const before = (
      await fixture
        .sql()
        .query<{ n: number }>(
          'select count(*)::int n from whatsmedi_crm_actions where account_id=$1',
          [otherAccount]
        )
    ).rows[0].n;
    expect(
      (
        await actions(
          request(
            {
              account_id: otherAccount,
              contact_id: contactId,
              action_type: 'follow_up',
              title: 'SYNTHETIC cross account',
            },
            ownerKey.plaintext
          )
        )
      ).status
    ).toBe(403);
    const after = (
      await fixture
        .sql()
        .query<{ n: number }>(
          'select count(*)::int n from whatsmedi_crm_actions where account_id=$1',
          [otherAccount]
        )
    ).rows[0].n;
    expect(after).toBe(before);
  });

  it('denies an insufficient role and allows a sufficient role', async () => {
    await expect(
      authorizeAccountAccess(fixture.db, {
        userId: viewerId,
        requestedAccountId: accountId,
        minimumRole: 'agent',
      })
    ).rejects.toThrow(/Insufficient role/);
    expect(
      (
        await actions(
          request(
            {
              contact_id: contactId,
              action_type: 'follow_up',
              title: 'SYNTHETIC viewer task',
            },
            viewerKey.plaintext
          )
        )
      ).status
    ).toBe(403);
    const agent = await authorizeAccountAccess(fixture.db, {
      userId: agentId,
      requestedAccountId: accountId,
      minimumRole: 'agent',
    });
    expect(agent.role).toBe('agent');
    expect(agent.accountId).toBe(accountId);
  });

  it('does not let a service client bypass application authorization', async () => {
    const before = (
      await fixture
        .sql()
        .query<{ n: number }>('select count(*)::int n from whatsmedi_journeys')
    ).rows[0].n;
    await expect(
      operate(
        fixture.db,
        { accountId, userId: ownerId } as never,
        randomUUID(),
        'entry',
        { name: 'SYNTHETIC', phone: '910000000111' }
      )
    ).rejects.toThrow(/Application authorization required/);
    const after = (
      await fixture
        .sql()
        .query<{ n: number }>('select count(*)::int n from whatsmedi_journeys')
    ).rows[0].n;
    expect(after).toBe(before);
  });

  it('fails safely on malformed or missing account context', async () => {
    await expect(
      authorizeAccountAccess(fixture.db, {
        userId: 'not-a-user',
        requestedAccountId: accountId,
        minimumRole: 'agent',
      })
    ).rejects.toThrow(/Malformed account context/);
    await expect(
      authorizeAccountAccess(fixture.db, {
        userId: ownerId,
        requestedAccountId: 'account-1',
        minimumRole: 'agent',
      })
    ).rejects.toThrow(/Malformed account context/);
    expect(
      (
        await actions(
          request(
            { accountId: 'not-a-uuid', contact_id: contactId },
            ownerKey.plaintext
          )
        )
      ).status
    ).toBe(400);
    expect((await actions(request({}, strangerKey.plaintext))).status).not.toBe(
      201
    );
  });
});
