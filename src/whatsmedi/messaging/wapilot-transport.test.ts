import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  authorizeAccountAccess,
  type AccountAuthorization,
} from '../operations/account-authorization';
import { createOperationalDatabase } from '../operations/testing/database';
import { SupabaseWaPilotTransportRepository } from './supabase-wapilot-transport-repository';
import {
  WaPilotTransportService,
  waPilotPayloadSha256,
  type WaPilotInboundVerifier,
} from './wapilot-transport';

describe('WaPilot transport-readiness boundary (local PostgreSQL)', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
  let account: string;
  let user: string;
  let actor: AccountAuthorization;
  let foreignActor: AccountAuthorization;
  let channelIdentityId: string;
  let service: WaPilotTransportService;
  let verified: { channelIdentityId: string; wamid: string; correlationId: string; payloadSha256: string } | null;

  const verifier: WaPilotInboundVerifier = {
    verify: async () => verified,
  };

  async function addActor(label: string) {
    const accountId = randomUUID();
    const userId = randomUUID();
    await fixture.sql().query(
      "insert into auth.users(id,phone,phone_confirmed_at) values($1,$2,now())",
      [userId, `9100${label}${Math.floor(Math.random() * 100000).toString().padStart(5, '0')}`]
    );
    await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [accountId, userId]);
    await fixture.sql().query(
      "insert into profiles(user_id,account_id,account_role) values($1,$2,'owner')",
      [userId, accountId]
    );
    return {
      accountId,
      userId,
      actor: await authorizeAccountAccess(fixture.db, { userId }),
    };
  }

  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    await fixture.sql().exec(
      await readFile('supabase/migrations/20261103112247_health_os_reconciliation.sql', 'utf8')
    );
    await fixture.sql().exec(
      await readFile('supabase/migrations/20261105040000_wapilot_transport_readiness.sql', 'utf8')
    );
    const primary = await addActor('401');
    const foreign = await addActor('402');
    account = primary.accountId;
    user = primary.userId;
    actor = primary.actor;
    foreignActor = foreign.actor;
    channelIdentityId = randomUUID();
    await fixture.sql().query(
      `insert into public.whatsmedi_wapilot_channel_identities(
        id,account_id,channel_reference,binding_version,verified_by
      ) values($1,$2,'synthetic-channel-ref','local-v1',$3)`,
      [channelIdentityId, account, user]
    );
    verified = {
      channelIdentityId,
      wamid: 'wamid.synthetic.inbound.0001',
      correlationId: `correlation-${randomUUID()}`,
      payloadSha256: waPilotPayloadSha256('synthetic-inbound-payload'),
    };
    service = new WaPilotTransportService(
      new SupabaseWaPilotTransportRepository(fixture.db),
      verifier
    );
  }, 30000);

  afterAll(async () => {
    if (fixture) await fixture.close();
  });

  it('persists a verified inbound receipt and outbound-ready intent once, including WAMID correlation, without a delivery claim', async () => {
    const inboundKey = `wapilot-inbound-${randomUUID()}`;
    const inbound = await service.recordVerifiedInbound(actor, inboundKey, { raw: 'ignored by verifier' });
    expect(inbound).toMatchObject({ state: 'received', direction: 'inbound', replayed: false });
    const replay = await service.recordVerifiedInbound(actor, inboundKey, { raw: 'ignored by verifier' });
    expect(replay).toEqual({ ...inbound, replayed: true });

    const outboundInput = {
      commandKey: `wapilot-outbound-${randomUUID()}`,
      channelIdentityId,
      correlationId: verified!.correlationId,
      recipientBindingReference: `recipient_binding:${randomUUID()}`,
      renderingReference: `rendering_reference:${randomUUID()}`,
      payloadSha256: waPilotPayloadSha256('synthetic-outbound-payload'),
      inReplyToWamid: verified!.wamid,
    };
    const outbound = await service.prepareOutbound(actor, outboundInput);
    expect(outbound).toMatchObject({ state: 'outbound_ready', direction: 'outbound', deliveryClaimed: false });
    const outboundReplay = await service.prepareOutbound(actor, outboundInput);
    expect(outboundReplay).toEqual({ ...outbound, replayed: true });
    const snapshot = await service.snapshot(actor, channelIdentityId);
    expect(snapshot.health).toMatchObject({ state: 'unverified' });
    expect(snapshot.messages).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: inbound.messageId, inboundWamid: verified!.wamid, state: 'received' }),
      expect.objectContaining({ id: outbound.messageId, inReplyToWamid: verified!.wamid, state: 'outbound_ready' }),
    ]));
    expect(JSON.stringify(snapshot)).not.toContain('synthetic-outbound-payload');
    expect(await service.recordDeliveryReceipt({ receiptReference: 'synthetic-receipt', state: 'pending_verification' }))
      .toEqual({ accepted: false, reason: 'contract_unverified' });
    const receipts = await fixture.sql().query<{ count: number }>(
      'select count(*)::int as count from public.whatsmedi_wapilot_delivery_receipts where account_id=$1',
      [account]
    );
    expect(receipts.rows[0].count).toBe(0);
  });

  it('persists retry/unavailable transport state without falsely marking delivery', async () => {
    const outbound = await service.prepareOutbound(actor, {
      commandKey: `wapilot-retry-outbound-${randomUUID()}`,
      channelIdentityId,
      correlationId: `correlation-${randomUUID()}`,
      recipientBindingReference: `recipient_binding:${randomUUID()}`,
      renderingReference: `rendering_reference:${randomUUID()}`,
      payloadSha256: waPilotPayloadSha256('synthetic-retry-payload'),
    });
    const retry = await service.scheduleRetry(actor, {
      commandKey: `wapilot-retry-${randomUUID()}`,
      channelIdentityId,
      messageId: outbound.messageId,
      nextRetryAt: new Date(Date.now() + 60_000).toISOString(),
    });
    expect(retry).toMatchObject({ messageId: outbound.messageId, state: 'retry_pending', retryCount: 1, deliveryClaimed: false });
    const unavailable = await service.markUnavailable(actor, {
      commandKey: `wapilot-unavailable-${randomUUID()}`,
      channelIdentityId,
      messageId: outbound.messageId,
      errorCode: 'contract_unverified',
    });
    expect(unavailable).toMatchObject({ messageId: outbound.messageId, state: 'unavailable', deliveryClaimed: false });
    const snapshot = await service.snapshot(actor, channelIdentityId);
    expect(snapshot.health).toMatchObject({ state: 'unavailable', lastErrorCode: 'contract_unverified' });
    expect(snapshot.messages.find((message) => message.id === outbound.messageId)).toMatchObject({
      state: 'unavailable',
      providerMessageId: null,
    });
  });

  it('rejects forged verifier output, foreign tenant access, revoked channel, raw recipients, and browser-role RPC calls without side effects', async () => {
    verified = null;
    await expect(
      service.recordVerifiedInbound(actor, `wapilot-forged-${randomUUID()}`, { wamid: 'forged' })
    ).rejects.toMatchObject({ code: '42501' });
    verified = {
      channelIdentityId,
      wamid: 'wamid.synthetic.inbound.0002',
      correlationId: `correlation-${randomUUID()}`,
      payloadSha256: waPilotPayloadSha256('synthetic-inbound-payload-2'),
    };
    await expect(
      service.prepareOutbound(foreignActor, {
        commandKey: `wapilot-foreign-${randomUUID()}`,
        channelIdentityId,
        correlationId: `correlation-${randomUUID()}`,
        recipientBindingReference: `recipient_binding:${randomUUID()}`,
        renderingReference: `rendering_reference:${randomUUID()}`,
        payloadSha256: waPilotPayloadSha256('foreign'),
      })
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      service.prepareOutbound(actor, {
        commandKey: `wapilot-raw-recipient-${randomUUID()}`,
        channelIdentityId,
        correlationId: `correlation-${randomUUID()}`,
        recipientBindingReference: '+910000000000',
        renderingReference: `rendering_reference:${randomUUID()}`,
        payloadSha256: waPilotPayloadSha256('raw-recipient'),
      })
    ).rejects.toMatchObject({ code: '22023' });
    await fixture.sql().query(
      "update public.whatsmedi_wapilot_channel_identities set status='revoked',revoked_at=now(),revoked_by=$2,revocation_reason='synthetic test' where id=$1",
      [channelIdentityId, user]
    );
    await expect(
      service.prepareOutbound(actor, {
        commandKey: `wapilot-revoked-${randomUUID()}`,
        channelIdentityId,
        correlationId: `correlation-${randomUUID()}`,
        recipientBindingReference: `recipient_binding:${randomUUID()}`,
        renderingReference: `rendering_reference:${randomUUID()}`,
        payloadSha256: waPilotPayloadSha256('revoked'),
      })
    ).rejects.toMatchObject({ code: '42501' });
    await fixture.sql().exec('set role authenticated');
    await expect(
      fixture.sql().query(
        "select public.whatsmedi_wapilot_transport_snapshot(gen_random_uuid(),gen_random_uuid(),gen_random_uuid())"
      )
    ).rejects.toThrow();
    await fixture.sql().exec('reset role');
    const foreignEffects = await fixture.sql().query<{ count: number }>(
      'select count(*)::int as count from public.whatsmedi_wapilot_transport_messages where account_id=$1',
      [foreignActor.accountId]
    );
    expect(foreignEffects.rows[0].count).toBe(0);
  });
});
