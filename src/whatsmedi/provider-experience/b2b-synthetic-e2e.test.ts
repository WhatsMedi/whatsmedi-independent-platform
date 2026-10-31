import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createHmac, randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createOperationalDatabase } from '@/whatsmedi/operations/testing/database';

const boundary = vi.hoisted(() => ({ db: null as SupabaseClient | null }));
vi.mock('@/lib/flows/admin-client', () => ({ supabaseAdmin: () => boundary.db! }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => boundary.db! }));
vi.mock('next/navigation', () => ({ redirect: () => { throw new Error('Synthetic login redirect'); } }));
vi.mock('@/lib/whatsapp/send-message', () => ({ sendMessageToConversation: vi.fn() }));

import { POST as provision } from '@/app/api/provider/provision/route';
import { GET as workspace, POST as providerAction } from '@/app/api/provider/experience/route';
import { requireAuthorizedProvider } from './page-auth';
import { operate } from '@/whatsmedi/operations/service';
import { handleSignedProviderInbound } from './whatsapp-handoff';
import { sendMessageToConversation } from '@/lib/whatsapp/send-message';

describe('B2B synthetic session-to-provider operation and handoff', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
  const a = { accountId: randomUUID(), userId: randomUUID() };
  const b = { accountId: randomUUID(), userId: randomUUID() };
  const staffId = randomUUID();
  const orphanId = randomUUID();
  let sessionUserId: string | null = a.userId;
  const signup = {
    displayName: 'SYNTHETIC B2B provider A', organisationName: 'SYNTHETIC B2B account A',
    clinicName: 'SYNTHETIC B2B clinic A', providerType: 'DOCTOR', channel: 'web',
  };
  const foreignMarker = 'SYNTHETIC TENANT B PRIVATE MARKER';
  const request = (path: string, body?: unknown, key = randomUUID()) => new Request(
    `https://b2b-test.invalid${path}`,
    body === undefined ? undefined : {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify(body),
    },
  );
  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    boundary.db = fixture.db;
    await fixture.sql().exec('alter table accounts add column name text');
    for (const userId of [a.userId, b.userId, staffId, orphanId]) {
      await fixture.sql().query("insert into auth.users values($1,'910000000111',now())", [userId]);
    }
    for (const tenant of [a, b]) {
      await fixture.sql().query('insert into accounts(id,owner_user_id,name) values($1,$2,$3)',
        [tenant.accountId, tenant.userId, tenant === a ? 'SYNTHETIC A' : foreignMarker]);
      await fixture.sql().query("insert into profiles values($1,$2,'owner')", [tenant.userId, tenant.accountId]);
    }
    await fixture.sql().query("insert into profiles values($1,$2,'agent')", [staffId, a.accountId]);
    vi.spyOn(fixture.db.auth, 'getUser').mockImplementation(async () => ({
      data: { user: sessionUserId ? { id: sessionUserId } : null }, error: null,
    } as Awaited<ReturnType<typeof fixture.db.auth.getUser>>));
  }, 30000);
  afterAll(async () => { vi.restoreAllMocks(); await fixture?.close(); });

  it('resolves authenticated session, profile, account and owner through the page guard', async () => {
    const { authorization } = await requireAuthorizedProvider();
    expect(authorization).toEqual({ accountId: a.accountId, userId: a.userId, role: 'owner' });
  });

  it('provisions both synthetic tenants through the real route and rejects conflicting replay', async () => {
    const key = randomUUID();
    const first = await provision(request('/api/provider/provision', signup, key));
    expect(first.status).toBe(200);
    const result = await first.json();
    expect(await (await provision(request('/api/provider/provision', signup, key))).json()).toEqual(result);
    expect((await provision(request('/api/provider/provision', { ...signup, clinicName: 'different' }, key))).status).toBe(409);
    sessionUserId = b.userId;
    expect((await provision(request('/api/provider/provision', {
      ...signup, displayName: foreignMarker, organisationName: foreignMarker, clinicName: foreignMarker,
    }))).status).toBe(200);
    sessionUserId = a.userId;
    const memberships = await fixture.sql().query<{ account_id: string }>(
      'select account_id from whatsmedi_person_accounts where account_id=$1', [a.accountId]);
    expect(memberships.rows).toHaveLength(1);
    expect(memberships.rows[0].account_id).toBe(a.accountId);
    const event = await fixture.sql().query<{ account_id: string; recorded_by: string }>(
      "select account_id,recorded_by from whatsmedi_health_events where event_type='gate2.provision' and metadata->>'commandKey'=$1", [key]);
    expect(event.rows).toHaveLength(1);
    expect(event.rows[0]).toMatchObject({ account_id: a.accountId, recorded_by: a.userId });
  });

  it('allows own workspace and service operation; attributes SQL command, event and audit to tenant A', async () => {
    const response = await workspace(request('/api/provider/experience'));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.context.accountId).toBe(a.accountId);
    expect(JSON.stringify(body)).not.toContain(foreignMarker);
    expect(JSON.stringify(body)).not.toContain(b.accountId);
    const { db, authorization } = await requireAuthorizedProvider();
    const key = randomUUID();
    const clinic = (await fixture.sql().query<{ id: string }>(
      'select id from whatsmedi_clinics where account_id=$1', [a.accountId])).rows[0];
    const provider = body.data.context.providerId;
    const result = await operate(db, authorization, key, 'service', {
      providerId: provider, clinicId: clinic.id, name: 'SYNTHETIC B2B service A',
    });
    expect(result.serviceId).toBeTruthy();
    const service = (await fixture.sql().query<{ account_id: string }>(
      'select account_id from whatsmedi_services where id=$1', [result.serviceId])).rows[0];
    expect(service.account_id).toBe(a.accountId);
    const commands = await fixture.sql().query<{ account_id: string; actor_id: string }>(
      'select account_id,actor_id from whatsmedi_operational_commands where command_key=$1', [key]);
    expect(commands.rows).toHaveLength(1);
    expect(commands.rows[0]).toMatchObject({ account_id: a.accountId, actor_id: a.userId });
    const audit = await fixture.sql().query<{ account_id: string }>(
      'select account_id from whatsmedi_ai_audit where correlation_id=$1', [key]);
    expect(audit.rows.length).toBeGreaterThan(0);
    expect(audit.rows.every(row => row.account_id === a.accountId)).toBe(true);
    const injected = await workspace(request(`/api/provider/experience?accountId=${b.accountId}`));
    expect(injected.status).toBe(200);
    const ownContext = await injected.json();
    expect(ownContext.data.context.accountId).toBe(a.accountId);
    expect(JSON.stringify(ownContext)).not.toContain(foreignMarker);
  });

  it('denies tenant B resource use and caller-supplied tenant override with zero foreign data returned', async () => {
    const { db, authorization } = await requireAuthorizedProvider();
    const foreign = (await fixture.sql().query<{ id: string }>(
      'select id from whatsmedi_clinics where account_id=$1', [b.accountId])).rows[0];
    await expect(operate(db, authorization, randomUUID(), 'service', {
      clinicId: foreign.id, name: 'SYNTHETIC attack',
    })).rejects.toMatchObject({ code: '42501' });
    for (const handler of [provision, providerAction]) {
      const response = await handler(request('/api/provider', {
        ...signup, accountId: b.accountId, action: 'handoff_create', destination: '/provider',
      }));
      expect(response.status).toBe(403);
      const body = await response.text();
      expect(body).not.toContain(foreignMarker);
      expect(body).not.toContain(b.accountId);
    }
    expect((await fixture.sql().query<{ n: number }>(
      "select count(*)::int n from whatsmedi_services where name='SYNTHETIC attack'"
    )).rows[0].n).toBe(0);
  });

  it('persists actor-bound handoff, denies tenant B, consumes once and persists audit across reopen', async () => {
    const created = await providerAction(request('/api/provider/experience', {
      action: 'handoff_create', destination: '/provider',
    }));
    expect(created.status).toBe(200);
    const handoff = (await created.json()).data;
    const token = handoff.url.split('#')[1];
    const rows = await fixture.sql().query<{ account_id: string; actor_id: string; token_hash: string }>(
      'select account_id,actor_id,token_hash from whatsmedi_provider_handoffs');
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0]).toMatchObject({ account_id: a.accountId, actor_id: a.userId });
    expect(rows.rows[0].token_hash).not.toBe(token);
    sessionUserId = b.userId;
    const denied = await providerAction(request('/api/provider/experience', { action: 'handoff_use', token }));
    expect(denied.status).toBe(403);
    expect(await denied.text()).not.toContain('destination');
    sessionUserId = a.userId;
    const accepted = await providerAction(request('/api/provider/experience', { action: 'handoff_use', token }));
    expect(accepted.status).toBe(200);
    expect((await accepted.json()).data.destination).toBe('/provider');
    expect((await providerAction(request('/api/provider/experience', { action: 'handoff_use', token }))).status).toBe(403);
    await fixture.reopen();
    const audits = await fixture.sql().query<{ account_id: string; action: string; metadata: { actorId: string; decision: string } }>(
      "select account_id,action,metadata from whatsmedi_ai_audit where action in ('gate2.provider.handoff_create','gate2.provider.handoff_use')");
    expect(audits.rows.some(row => row.account_id === a.accountId && row.metadata.actorId === a.userId && row.action === 'gate2.provider.handoff_use' && row.metadata.decision === 'allowed')).toBe(true);
    expect(audits.rows.some(row => row.account_id === b.accountId && row.metadata.actorId === b.userId && row.metadata.decision === 'denied')).toBe(true);
  });

  it('denies anonymous, missing membership and viewer; denies agent privileged provisioning and role assignment', async () => {
    for (const id of [null, orphanId]) {
      sessionUserId = id;
      expect((await workspace(request('/api/provider/experience'))).status).toBe(id ? 403 : 401);
      await expect(requireAuthorizedProvider()).rejects.toThrow();
    }
    sessionUserId = staffId;
    expect((await provision(request('/api/provider/provision', signup))).status).toBe(403);
    expect((await providerAction(request('/api/provider/experience', {
      action: 'assign_role', userId: staffId, role: 'owner',
    }))).status).toBe(403);
    await fixture.sql().query("update profiles set account_role='viewer' where user_id=$1", [staffId]);
    expect((await workspace(request('/api/provider/experience'))).status).toBe(403);
    sessionUserId = a.userId;
  });

  it('rejects invalid channel, missing idempotency, unknown actions and malformed JSON', async () => {
    expect((await provision(request('/api/provider/provision', { ...signup, channel: 'sms' }))).status).toBe(400);
    expect((await provision(new Request('https://b2b-test.invalid/api/provider/provision', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(signup),
    }))).status).toBe(400);
    expect((await providerAction(request('/api/provider/experience', { action: 'unknown' }))).status).toBe(400);
    expect((await providerAction(new Request('https://b2b-test.invalid/api/provider/experience', {
      method: 'POST', body: '{',
    }))).status).toBe(400);
  });

  it('attributes signed handoff delivery to the authorized account and audits uncertain delivery without retry', async () => {
    const contactId = (await fixture.sql().query<{ id: string }>(
      'select id from contacts where account_id=$1', [a.accountId])).rows[0].id;
    const conversationId = randomUUID();
    await fixture.sql().query('insert into conversations values($1,$2,$3,$4)',
      [conversationId, a.accountId, a.userId, contactId]);
    await fixture.sql().query("insert into whatsapp_config values($1,'synthetic-b2b-channel','connected')", [a.accountId]);
    const makeInput = async () => {
      const messageId = randomUUID();
      const rawBody = JSON.stringify({ entry: [{ changes: [{ value: {
        metadata: { phone_number_id: 'synthetic-b2b-channel' },
        messages: [{ id: messageId, from: '910000000111', type: 'text', text: { body: '/provider' } }],
      } }] }] });
      await fixture.sql().query(
        "insert into messages(id,conversation_id,sender_type,status,message_id,content_text) values($1,$2,'customer','delivered',$3,'/provider')",
        [randomUUID(), conversationId, messageId]);
      return { rawBody, signature: 'sha256=' + createHmac('sha256', 'synthetic-signature-secret').update(rawBody).digest('hex'),
        accountId: a.accountId, contactId, conversationId, messageId, phoneNumberId: 'synthetic-b2b-channel' };
    };
    vi.mocked(sendMessageToConversation).mockResolvedValue({} as Awaited<ReturnType<typeof sendMessageToConversation>>);
    const success = await makeInput();
    expect(await handleSignedProviderInbound(fixture.db, success)).toEqual({ status: 'sent' });
    expect(sendMessageToConversation).toHaveBeenCalledWith(fixture.db, a.accountId,
      expect.objectContaining({ conversationId, messageType: 'text' }));
    const sent = await fixture.sql().query<{ account_id: string; metadata: { actorId: string } }>(
      "select account_id,metadata from whatsmedi_ai_audit where correlation_id=$1 and action='gate2.provider.handoff_sent'",
      [success.messageId]);
    expect(sent.rows).toHaveLength(1);
    expect(sent.rows[0]).toMatchObject({ account_id: a.accountId, metadata: { actorId: a.userId } });
    expect(JSON.stringify(vi.mocked(sendMessageToConversation).mock.calls.map(call => call[2]))).not.toContain(foreignMarker);
    vi.mocked(sendMessageToConversation).mockRejectedValueOnce(new Error('Synthetic delivery failure'));
    const failed = await makeInput();
    expect(await handleSignedProviderInbound(fixture.db, failed)).toEqual({ status: 'uncertain' });
    expect(await handleSignedProviderInbound(fixture.db, failed)).toEqual({ status: 'denied' });
    expect(sendMessageToConversation).toHaveBeenCalledTimes(2);
    const denial = await fixture.sql().query<{ account_id: string; metadata: { reason: string } }>(
      'select account_id,metadata from whatsmedi_ai_audit where correlation_id=$1', [failed.messageId]);
    expect(denial.rows.some(row => row.account_id === a.accountId && row.metadata.reason === 'delivery_uncertain_no_automatic_retry')).toBe(true);
    expect(denial.rows.every(row => row.account_id === a.accountId)).toBe(true);
  });
});
