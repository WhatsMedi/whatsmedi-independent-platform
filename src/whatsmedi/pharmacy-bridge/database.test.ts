import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createOperationalDatabase } from '../operations/testing/database';
import { operate } from '../operations/service';
import { authorizeAccountAccess } from '../operations/account-authorization';
const mocks = vi.hoisted(() => ({ account: vi.fn(), admin: vi.fn() }));
vi.mock('@/lib/auth/account', async (original) => ({
  ...(await original<typeof import('@/lib/auth/account')>()),
  getCurrentAccount: mocks.account,
}));
vi.mock('@/lib/automations/admin-client', () => ({
  supabaseAdmin: mocks.admin,
}));
import { grantHandler, requestHandler, eventHandler } from './handlers';
import { POST as reviewApproval } from '@/app/api/v1/whatsmedi/pharmacy/review-approvals/route';
import { createHmac } from 'node:crypto';

describe('Bridge authority, transactions, durable workers and generic CRM projection — isolated PostgreSQL', () => {
  let f: Awaited<ReturnType<typeof createOperationalDatabase>>;
  const account = randomUUID(),
    customer = randomUUID(),
    reviewer = randomUUID(),
    b = randomUUID(),
    foreign = randomUUID();
  let person: string, provider: string;
  const request = (
    id = randomUUID(),
    key = randomUUID(),
    items = ['SYNTHETIC_ALLOWED']
  ) => ({
    id,
    accountId: account,
    customerId: customer,
    personId: person,
    bindingId: b,
    clientKey: key,
    fingerprint: 'fingerprint-' + key,
    items,
    payload: { fixture: true },
  });
  const call = async (name: string, args: unknown[]) =>
    (
      await f
        .sql()
        .query<{ value: unknown }>(
          'select ' +
            name +
            '(' +
            args.map((_, i) => '$' + (i + 1)).join(',') +
            ') as value',
          args
        )
    ).rows[0].value as Record<string, unknown>;
  const submit = (
    r: ReturnType<typeof request>,
    docs: string[] = [],
    session = 'session'
  ) => call('wm_bridge_submit', [JSON.stringify(r), docs, session]);
  const claim = () => call('wm_bridge_claim', [account]);
  const finish = (c: Record<string, unknown>) =>
    call('wm_bridge_finish', [c.id, account, c.lease_id]);
  const event = (
    id: string,
    sequence: number,
    state: string,
    eventId = randomUUID()
  ) => ({ requestId: id, eventId, sequence, state });
  const enqueue = (
    e: ReturnType<typeof event>,
    fingerprint = JSON.stringify(e)
  ) => call('wm_bridge_enqueue', [b, JSON.stringify(e), fingerprint]);
  beforeAll(async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://localhost');
    f = await createOperationalDatabase();
    await f
      .sql()
      .query(
        "insert into auth.users values($1,'15550000001',now()),($2,'15550000002',now())",
        [customer, reviewer]
      );
    await f
      .sql()
      .query('insert into accounts(id,owner_user_id) values($1,$2)', [
        account,
        customer,
      ]);
    await f
      .sql()
      .query("insert into profiles values($1,$2,'owner'),($3,$2,'admin')", [
        customer,
        account,
        reviewer,
      ]);
    const actor = await authorizeAccountAccess(f.db, {
      userId: customer,
      requestedAccountId: account,
      minimumRole: 'agent',
    });
    const provision = await operate(f.db, actor, randomUUID(), 'provision', {
      displayName: 'SYNTHETIC provider',
      organisationName: 'SYNTHETIC org',
      clinicName: 'SYNTHETIC clinic',
      providerType: 'PHARMACY',
    });
    provider = provision.providerId;
    // Reuse the already-provisioned canonical identity/contact. Never duplicate a verified phone mapping.
    person = (
      await f
        .sql()
        .query<{ person_id: string }>(
          'select person_id from whatsmedi_wacrm_contact_mappings where account_id=$1',
          [account]
        )
    ).rows[0].person_id;
    await f
      .sql()
      .query(
        'insert into whatsmedi_person_accounts(account_id,person_id) values($1,$2) on conflict do nothing',
        [account, person]
      );
    await f
      .sql()
      .query(
        "insert into whatsmedi_person_authorizations(account_id,person_id,actor_type,actor_id,purpose,relationship) values($1,$2,'patient',$3,'medication_action','self')",
        [account, person, customer]
      );
    await f
      .sql()
      .exec(
        (
          await readFile(
            'supabase/migrations/20261003120000_whatsmedi_gate5_supply.sql',
            'utf8'
          )
        ).replace(/^\uFEFF/, '')
      );
    await f
      .sql()
      .query(
        "update whatsmedi_providers set participation_status='active',participation_reference='SYNTHETIC_PARTICIPATION',professional_verification='verified',verification_reference='SYNTHETIC_PROVIDER_CREDENTIAL',verification_actor=$2,verification_expires_at=now()+interval '1 day' where id=$1",
        [provider, reviewer]
      );
    // Synthetic generic CRM/Storage infrastructure; not hosted Storage or JWT certification.
    await f.sql()
      .exec(`create table pipelines(id uuid primary key default gen_random_uuid(),account_id uuid,user_id uuid,name text);
   create table pipeline_stages(id uuid primary key default gen_random_uuid(),pipeline_id uuid,name text,position int,color text);
   create table deals(id uuid primary key default gen_random_uuid(),account_id uuid,user_id uuid,pipeline_id uuid,stage_id uuid,contact_id uuid,title text,value numeric,currency text,status text);
   create table contact_notes(id uuid primary key default gen_random_uuid(),account_id uuid,user_id uuid,contact_id uuid,note_text text);
   create schema if not exists storage;create table if not exists storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);`);
    await f
      .sql()
      .exec(
        await readFile(
          'supabase/migrations/20261011044515_whatsmedi_bridge_authority_outbox.sql',
          'utf8'
        )
      );
    await f
      .sql()
      .exec(
        await readFile(
          'supabase/migrations/20261016140219_pharmacy_transaction_actions.sql',
          'utf8'
        )
      );
    await f
      .sql()
      .query(
        "insert into wm_bridge_bindings(id,account_id,provider_id,branch_id,issuer,waba_id,phone_number_id,secret_ref,active,review_user_id,review_credential_reference,review_verified_by,review_expires_at) values($1,$2,$3,'branch','fixture','waba','number','WHATSMEDI_BRIDGE_KEY_FIXTURE',true,$4,'SYNTHETIC_REVIEW_CREDENTIAL',$5,now()+interval '1 day')",
        [b, account, provider, customer, reviewer]
      );
    await f
      .sql()
      .exec(
        "insert into wm_bridge_product_rules values('SYNTHETIC_ALLOWED','ALLOWED','fixture',now()+interval '1 day',false),('SYNTHETIC_PROHIBITED','PROHIBITED','fixture',now()+interval '1 day',true),('SYNTHETIC_RX','ALLOWED','fixture',now()+interval '1 day',true)"
      );
    mocks.admin.mockReturnValue(f.db);
    mocks.account.mockResolvedValue({
      accountId: account,
      userId: customer,
      supabase: {
        auth: {
          getSession: async () => ({
            data: { session: { access_token: 'synthetic-session-fixture' } },
          }),
        },
      },
    });
    vi.stubEnv(
      'WHATSMEDI_BRIDGE_KEY_FIXTURE',
      'synthetic-fixture-key-at-least-32-characters'
    );
  }, 30000);
  afterAll(async () => {
    if (f) await f.close();
    vi.unstubAllEnvs();
  });
  it('replays legacy compatibility without weakening the canonical secret-reference constraint', async () => {
    const sql = await readFile('supabase/migrations/20261106072351_reconcile_wm_bridge_bindings_runtime_contract.sql', 'utf8');
    await f.sql().exec(sql);
    await f.sql().exec(sql);
    const constraint = await f.sql().query<{n:number}>("select count(*)::int n from pg_constraint where conrelid='wm_bridge_bindings'::regclass and conname='wm_bridge_bindings_secret_ref_check'");
    expect(constraint.rows[0].n).toBe(1);
    const required = await f.sql().query<{required:boolean}>("select attnotnull as required from pg_attribute where attrelid='wm_bridge_bindings'::regclass and attname='secret_ref'");
    expect(required.rows[0].required).toBe(true);
    await expect(f.sql().query("insert into wm_bridge_bindings(id,account_id,provider_id,branch_id,issuer,waba_id,phone_number_id,secret_ref) values($1,$2,$3,'branch','bad-secret-fixture','test','test','not_an_environment_reference')", [randomUUID(),account,provider])).rejects.toThrow(/check constraint/);
  });

  it('atomically queues intake and rejects conflicting replay, unknown/prohibited products and foreign principals', async () => {
    const r = request();
    const first = await submit(r);
    expect((await submit(r)).requestId).toBe(first.requestId);
    await expect(submit({ ...r, fingerprint: 'conflict' })).rejects.toThrow(
      'idempotency_conflict'
    );
    await expect(
      submit(request(undefined, undefined, ['UNKNOWN']))
    ).rejects.toThrow('product_compliance_hold');
    await expect(
      submit(request(undefined, undefined, ['SYNTHETIC_PROHIBITED']))
    ).rejects.toThrow('product_compliance_hold');
    await expect(
      submit(request(undefined, undefined, ['SYNTHETIC_RX']))
    ).rejects.toThrow('prescription_required');
    await expect(submit({ ...request(), customerId: foreign })).rejects.toThrow(
      'customer_consent_denied'
    );
  });
  it('requires current verified provider and consent, not a caller role or active binding alone', async () => {
    await f
      .sql()
      .query(
        "update whatsmedi_providers set professional_verification='not_verified' where id=$1",
        [provider]
      );
    await expect(submit(request())).rejects.toThrow('binding_denied');
    await f
      .sql()
      .query(
        "update whatsmedi_providers set professional_verification='verified' where id=$1",
        [provider]
      );
    await f
      .sql()
      .query(
        "update whatsmedi_person_authorizations set status='revoked' where actor_id=$1 and purpose='medication_action'",
        [customer]
      );
    await expect(submit(request())).rejects.toThrow('customer_consent_denied');
    await f
      .sql()
      .query(
        "update whatsmedi_person_authorizations set status='active' where actor_id=$1 and purpose='medication_action'",
        [customer]
      );
  });
  it('consumes an upload nonce once and rejects quarantine, arbitrary ids and cross-session attachment', async () => {
    const id = randomUUID(),
      document = randomUUID(),
      r = request();
    const g = {
      id,
      bindingId: b,
      accountId: account,
      customerId: customer,
      personId: person,
      requestId: r.id,
      sessionHash: 'session',
      tokenHash: 'hash',
      expiresAt: new Date(Date.now() + 500000).toISOString(),
    };
    await call('wm_bridge_issue_grant', [JSON.stringify(g)]);
    const metadata = {
      id: document,
      storagePath: 'private/' + document,
      mime: 'application/pdf',
      size: 32,
      sha256: 'synthetic-hash',
    };
    const reserve = () =>
      call('wm_bridge_reserve_upload', [
        id,
        account,
        customer,
        person,
        'session',
        'hash',
        JSON.stringify(metadata),
      ]);
    await reserve();
    await expect(reserve()).rejects.toThrow('upload_denied');
    await expect(submit(r, [document])).rejects.toThrow('document_denied');
    await expect(submit(r, [randomUUID()])).rejects.toThrow('document_denied');
    await f
      .sql()
      .query(
        "update wm_bridge_documents set scan_state='CLEAN',scanner_reference='synthetic-scanner-fixture' where id=$1",
        [document]
      );
    await expect(submit(r, [document], 'foreign-session')).rejects.toThrow(
      'document_denied'
    );
    expect((await submit(r, [document])).status).toBe('QUEUED');
    await expect(
      submit({ ...r, clientKey: randomUUID() }, [document])
    ).rejects.toThrow('document_denied');
  });
  it('uses atomic worker leases; wrong account/lease cannot complete and crash recovery changes ownership', async () => {
    const claims = await Promise.all([claim(), claim()]);
    expect(claims[0].id).not.toBe(claims[1].id);
    await expect(
      call('wm_bridge_finish', [claims[0].id, foreign, claims[0].lease_id])
    ).rejects.toThrow('lease_denied');
    await f
      .sql()
      .query(
        "update wm_bridge_outbox set leased_until=now()-interval '1 second' where id=$1",
        [claims[0].id]
      );
    await expect(finish(claims[0])).rejects.toThrow('lease_denied');
    const recovered = await claim();
    expect(recovered.id).toBe(claims[0].id);
    expect(recovered.lease_id).not.toBe(claims[0].lease_id);
    await finish(recovered);
    await finish(claims[1]);
  });
  it('projects complete ordered event lifecycle once to generic CRM and rejects stale/backward state', async () => {
    const r = request();
    await submit(r);
    await finish(await claim());
    await expect(
      call('wm_bridge_review', [account, reviewer, r.id])
    ).rejects.toThrow('qualified_pharmacist_required');
    await call('wm_bridge_review', [account, customer, r.id]);
    for (const [index, state] of [
      'QUOTED',
      'ORDERED',
      'FULFILMENT',
      'COMPLETED',
    ].entries()) {
      const e = event(r.id, index + 2, state);
      await enqueue(e);
      await finish(await claim());
      expect((await enqueue(e)).status).toBe('DONE');
    }
    const notes = await f
      .sql()
      .query<{ count: number }>(
        'select count(*)::int as count from contact_notes where note_text like $1',
        ['Request ' + r.id + '%']
      );
    expect(notes.rows[0].count).toBe(5);
    await enqueue(event(r.id, 2, 'QUOTED'));
    await expect(finish(await claim())).rejects.toThrow(
      'invalid_event_transition'
    );
  });
  it('backs off failures and persists dead letters without falsely acknowledging completion', async () => {
    const e = event(randomUUID(), 1, 'REQUESTED');
    await enqueue(e);
    let c = await claim();
    if (c.request_id !== e.requestId) {
      await call('wm_bridge_fail', [c.id, account, c.lease_id, 'fixture']);
      c = await claim();
    }
    for (let attempt = 0; attempt < 5; attempt++) {
      if (attempt) {
        await f
          .sql()
          .query('update wm_bridge_outbox set available_at=now() where id=$1', [
            c.id,
          ]);
        c = await claim();
      }
      await call('wm_bridge_fail', [
        c.id,
        account,
        c.lease_id,
        'synthetic_failure',
      ]);
    }
    expect((await enqueue(e)).status).toBe('DEAD');
  });
  it('reports actual terminal intake failure on replay rather than a new queued success', async () => {
    const r = request();
    await submit(r);
    await f
      .sql()
      .query("update wm_bridge_outbox set status='DEAD' where event_id=$1", [
        r.id,
      ]);
    const replay = await submit(r);
    expect(replay.status).toBe('DEAD');
    expect(replay.accepted).toBe(false);
    expect(replay.ok).toBe(false);
  });
  it('persists a pharmacist-approved quote, allows only the consented customer to accept its current version, and never fabricates payment completion', async () => {
    const r = request();
    await submit(r);
    await finish(await claim());
    await call('wm_bridge_review', [account, customer, r.id]);
    const quote = {
      reference: 'QUOTE-20261016',
      version: 1,
      currency: 'INR',
      totalMinor: 12500,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };
    const quoteAction = () => call('wm_bridge_provider_action', [
      account,
      customer,
      r.id,
      'QUOTED',
      JSON.stringify(quote),
      'quote:' + r.id,
      'a'.repeat(64),
    ]);
    expect((await quoteAction()).status).toBe('PENDING');
    expect((await quoteAction()).duplicate).toBe(true);
    await finish(await claim());
    await expect(
      call('wm_bridge_customer_accept_quote', [
        account, foreign, person, b, r.id, quote.reference, quote.version,
        'accept:' + r.id, 'b'.repeat(64),
      ])
    ).rejects.toThrow('customer_consent_denied');
    const accepted = await call('wm_bridge_customer_accept_quote', [
      account, customer, person, b, r.id, quote.reference, quote.version,
      'accept:' + r.id, 'b'.repeat(64),
    ]);
    expect(accepted.paymentState).toBe('EXTERNAL_CONFIRMATION_REQUIRED');
    await finish(await claim());
    await expect(
      call('wm_bridge_provider_action', [
        account, customer, r.id, 'COMPLETED', '{}', 'complete:' + r.id, 'c'.repeat(64),
      ])
    ).rejects.toThrow('invalid_transaction_action');
    await call('wm_bridge_provider_action', [
      account, customer, r.id, 'FULFILMENT', '{}', 'fulfil:' + r.id, 'd'.repeat(64),
    ]);
    await finish(await claim());
    const inbox = await call('wm_bridge_provider_inbox', [account, customer]);
    expect(inbox).toEqual(expect.arrayContaining([expect.objectContaining({ requestId: r.id, state: 'FULFILMENT' })]));
  });
  it('denies a pharmacist transaction action when the provider is suspended after intake', async () => {
    const r = request();
    await submit(r);
    await finish(await claim());
    await call('wm_bridge_review', [account, customer, r.id]);
    await f.sql().query('update whatsmedi_providers set active=false where id=$1', [provider]);
    await expect(
      call('wm_bridge_provider_action', [
        account, customer, r.id, 'EXCEPTION', '{}', 'suspended:' + r.id, 'e'.repeat(64),
      ])
    ).rejects.toThrow('binding_denied');
    await f.sql().query('update whatsmedi_providers set active=true where id=$1', [provider]);
  });
  it('denies direct authenticated/anonymous clinical storage, configuration and privileged functions', async () => {
    for (const role of ['anon', 'authenticated']) {
      await f.sql().exec('set role ' + role);
      try {
        await expect(
          f.sql().query('select * from wm_bridge_documents')
        ).rejects.toThrow();
        await expect(
          f.sql().query('select wm_bridge_claim($1)', [account])
        ).rejects.toThrow();
      } finally {
        await f.sql().exec('reset role');
      }
    }
    expect(
      (
        await f
          .sql()
          .query<{ public: boolean }>(
            "select public from storage.buckets where id='whatsmedi-bridge-quarantine'"
          )
      ).rows[0].public
    ).toBe(false);
  });
  it('issues through authenticated handler and queues product-command API without accepting caller identity', async () => {
    const response = await grantHandler(
      new Request('http://localhost/api/upload-grants', {
        method: 'POST',
        headers: { origin: 'http://localhost' },
        body: JSON.stringify({ bindingId: b, customerId: foreign }),
      })
    );
    expect(response.status).toBe(403);
    const validGrant = await grantHandler(
      new Request('http://localhost/api/upload-grants', {
        method: 'POST',
        headers: { origin: 'http://localhost' },
        body: JSON.stringify({ bindingId: b }),
      })
    );
    expect(validGrant.status).toBe(201);
    const result = await requestHandler(
      new Request('http://localhost/api/requests', {
        method: 'POST',
        headers: {
          origin: 'http://localhost',
          'idempotency-key': randomUUID(),
        },
        body: JSON.stringify({
          bindingId: b,
          items: ['SYNTHETIC_ALLOWED'],
          documentIds: [],
        }),
      })
    );
    expect(result.status).toBe(202);
    expect((await result.json()).ok).toBe(false);
    const crossAccount = await requestHandler(
      new Request('http://localhost/api/requests', {
        method: 'POST',
        headers: {
          origin: 'http://localhost',
          'idempotency-key': randomUUID(),
        },
        body: JSON.stringify({
          bindingId: b,
          items: [],
          documentIds: [],
          accountId: foreign,
        }),
      })
    );
    expect(crossAccount.status).toBe(403);
    expect(
      (
        await requestHandler(
          new Request('http://localhost/api/requests', {
            method: 'POST',
            headers: { origin: 'https://foreign.invalid' },
            body: '{}',
          })
        )
      ).status
    ).toBe(403);
  });
  it('denies authenticated grant issuance when canonical medication consent is revoked', async () => {
    const grantsBefore=await f.sql().query<{n:number}>('select count(*)::int n from wm_bridge_grants');
    await f.sql().query("update whatsmedi_person_authorizations set status='revoked' where actor_id=$1 and purpose='medication_action'",[customer]);
    try {
      const response=await grantHandler(new Request('http://localhost/api/upload-grants',{
        method:'POST',headers:{origin:'http://localhost'},body:JSON.stringify({bindingId:b}),
      }));
      expect(response.status).toBe(403);
      const grantsAfter=await f.sql().query<{n:number}>('select count(*)::int n from wm_bridge_grants');
      expect(grantsAfter.rows[0].n).toBe(grantsBefore.rows[0].n);
    } finally {
      await f.sql().query("update whatsmedi_person_authorizations set status='active' where actor_id=$1 and purpose='medication_action'",[customer]);
    }
  });
  it('authenticates signed routing dimensions and rejects tampering or legacy single-account events', async () => {
    const raw = JSON.stringify({
        schemaVersion: 2,
        issuer: 'fixture',
        providerId: provider,
        branchId: 'branch',
        wabaId: 'waba',
        phoneNumberId: 'number',
        eventId: randomUUID(),
        requestId: randomUUID(),
        sequence: 1,
        state: 'REQUESTED',
      }),
      ts = String(Date.now());
    const headers = {
      'x-whatsmedi-binding-id': b,
      'x-whatsmedi-timestamp': ts,
      'x-whatsmedi-signature':
        'sha256=' +
        createHmac('sha256', process.env.WHATSMEDI_BRIDGE_KEY_FIXTURE!)
          .update(ts + '.' + raw)
          .digest('hex'),
    };
    expect(
      (
        await eventHandler(
          new Request('http://localhost/events', {
            method: 'POST',
            headers,
            body: raw,
          })
        )
      ).status
    ).toBe(202);
    expect(
      (
        await eventHandler(
          new Request('http://localhost/events', {
            method: 'POST',
            headers,
            body: raw.replace('number', 'foreign-number'),
          })
        )
      ).status
    ).toBe(401);
  });
  it('requires AAL2 on the human review HTTP boundary, independently of a valid registered role', async () => {
    const r = request();
    await submit(r);
    const context = (level: string) => ({
      accountId: account,
      userId: customer,
      supabase: {
        auth: {
          getSession: async () => ({
            data: { session: { access_token: 'synthetic-session-fixture' } },
          }),
          mfa: {
            getAuthenticatorAssuranceLevel: async () => ({
              data: { currentLevel: level },
              error: null,
            }),
          },
        },
      },
    });
    const callRoute = () =>
      reviewApproval(
        new Request('http://localhost/review', {
          method: 'POST',
          headers: { origin: 'http://localhost' },
          body: JSON.stringify({ requestId: r.id }),
        })
      );
    mocks.account.mockResolvedValue(context('aal1'));
    expect((await callRoute()).status).toBe(403);
    mocks.account.mockResolvedValue(context('aal2'));
    expect((await callRoute()).status).toBe(200);
    // This verifies a synthetic assurance adapter; it is not a real human or TOTP enrollment claim.
  });
});
