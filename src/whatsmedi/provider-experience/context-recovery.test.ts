import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createOperationalDatabase } from '../operations/testing/database';
import { authorizeAccountAccess } from '../operations/account-authorization';
import { operate } from '../operations/service';

describe('canonical provider context after recovery prerequisite verification', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
  const accountId = randomUUID(), ownerId = randomUUID(), staffId = randomUUID();
  const foreignAccountId = randomUUID(), foreignOwnerId = randomUUID();
  let providerId: string;
  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    for (const id of [ownerId, staffId, foreignOwnerId]) {
      await fixture.sql().query("insert into auth.users values($1,'12025550191',now())", [id]);
    }
    await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2),($3,$4)', [accountId,ownerId,foreignAccountId,foreignOwnerId]);
    await fixture.sql().query("insert into profiles values($1,$2,'owner'),($3,$2,'agent'),($4,$5,'owner')", [ownerId,accountId,staffId,foreignOwnerId,foreignAccountId]);
    const owner = await authorizeAccountAccess(fixture.db, {userId:ownerId,requestedAccountId:accountId});
    await operate(fixture.db, owner, randomUUID(), 'provision', {
      displayName:'SYNTHETIC Provider', organisationName:'SYNTHETIC Organisation',
      clinicName:'SYNTHETIC Clinic', providerType:'DOCTOR',
    });
    providerId = (await fixture.sql().query<{id:string}>('select id from whatsmedi_providers where account_id=$1',[accountId])).rows[0].id;
    // Apply the real verification-only migration after its canonical foundation,
    // rather than reproducing an obsolete replacement function in the fixture.
    await fixture.sql().exec(await readFile('supabase/migrations/20261104113000_whatsmedi_provider_experience_context_recovery.sql','utf8'));
  }, 30000);
  afterAll(async () => { if (fixture) await fixture.close(); });
  const context = (actorId: string, action = 'context') => fixture.sql().query<{value:{providerId?:string|null;denied?:string;metrics?:unknown}}>(
    'select whatsmedi_provider_experience($1,$2,$3,$4::jsonb) as value',
    [accountId,actorId,action,JSON.stringify({correlationId:`synthetic-${action}`})],
  );
  it('resolves the actor-owned active provider through the canonical function', async () => {
    expect((await context(ownerId)).rows[0].value).toMatchObject({providerId,accountId});
    const audit = await fixture.sql().query<{n:number}>("select count(*)::int n from whatsmedi_ai_audit where action='gate2.provider.context' and metadata->>'decision'='allowed'");
    expect(audit.rows[0].n).toBe(1);
  });
  it('returns no provider identity for staff without an active provider record', async () => {
    expect((await context(staffId)).rows[0].value).toMatchObject({providerId:null});
  });
  it('denies foreign tenant context without leaking the provider', async () => {
    expect((await context(foreignOwnerId)).rows[0].value).toEqual({denied:'permission_denied'});
  });
  it('retains the canonical ledger and denies it to front-desk staff', async () => {
    expect((await context(ownerId,'ledger')).rows[0].value.metrics).toBeDefined();
    expect((await context(staffId,'ledger')).rows[0].value).toEqual({denied:'permission_denied'});
    expect((await context(ownerId,'unrecognised_action')).rows[0].value).toEqual({denied:'unknown_action'});
  });
  it('denies non-service-role execution', async () => {
    await fixture.sql().exec("create or replace function auth.role() returns text language sql as $$ select 'authenticated'::text $$");
    try { await expect(context(ownerId)).rejects.toThrow(/Service boundary required/); }
    finally { await fixture.sql().exec("create or replace function auth.role() returns text language sql as $$ select 'service_role'::text $$"); }
  });
});
