import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createOperationalDatabase } from './testing/database';
import { authorizeAccountAccess } from './account-authorization';
import type { AccountAuthorization } from './account-authorization';
import { operate, patient360 } from './service';
import {
  resolveProviderExperience,
  valueLedger,
} from '@/whatsmedi/provider-experience/service';
import { composeDashboard } from '@/whatsmedi/provider-experience/composer';
import { writeFile, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

describe('Gate 2 operational spines — real persistent PostgreSQL', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
  const actorIds = { accountId: randomUUID(), userId: randomUUID() };
  const outsiderIds = { accountId: randomUUID(), userId: randomUUID() };
  let actor: AccountAuthorization;
  let outsider: AccountAuthorization;
  let provision: Record<string, string>,
    entry: Record<string, string>,
    serviceId: string;
  const command = (
    op: Parameters<typeof operate>[3],
    payload: Record<string, unknown>,
    key = randomUUID()
  ) => operate(fixture.db, actor, key, op, payload);
  const transition = (state: string, details: Record<string, unknown> = {}) =>
    command('transition', { journeyId: entry.journeyId, state, ...details });
  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    for (const a of [actorIds, outsiderIds]) {
      await fixture
        .sql()
        .query("insert into auth.users values($1,'919900000001',now())", [
          a.userId,
        ]);
      await fixture
        .sql()
        .query('insert into accounts(id,owner_user_id) values($1,$2)', [
          a.accountId,
          a.userId,
        ]);
      await fixture
        .sql()
        .query("insert into profiles values($1,$2,'owner')", [
          a.userId,
          a.accountId,
        ]);
    }
    actor = await authorizeAccountAccess(fixture.db, {
      userId: actorIds.userId,
      requestedAccountId: actorIds.accountId,
      minimumRole: 'agent',
    });
    outsider = await authorizeAccountAccess(fixture.db, {
      userId: outsiderIds.userId,
      requestedAccountId: outsiderIds.accountId,
      minimumRole: 'agent',
    });
  }, 30000);
  afterAll(async () => {
    if (fixture) await fixture.close();
  });
  it('requires current account membership and verified mobile before any provisioning', async () => {
    await expect(
      operate(
        fixture.db,
        { accountId: actor.accountId, userId: outsider.userId } as never,
        randomUUID(),
        'provision',
        {}
      )
    ).rejects.toThrow(/authorization/i);
    await expect(
      authorizeAccountAccess(fixture.db, {
        userId: outsider.userId,
        requestedAccountId: actor.accountId,
        minimumRole: 'agent',
      })
    ).rejects.toThrow(/Cross-account/);
    await fixture
      .sql()
      .query('update auth.users set phone_confirmed_at=null where id=$1', [
        actor.userId,
      ]);
    await expect(command('provision', {})).rejects.toThrow(/mobile/i);
    await fixture
      .sql()
      .query('update auth.users set phone_confirmed_at=now() where id=$1', [
        actor.userId,
      ]);
  });
  it('atomically provisions identity, organisation, clinic, membership, activations and 15-day trial; replays deduplicate', async () => {
    const payload = {
      displayName: 'SYNTHETIC Provider',
      organisationName: 'SYNTHETIC Practice',
      clinicName: 'SYNTHETIC Clinic',
      providerType: 'DOCTOR',
    };
    const key = randomUUID();
    provision = await command('provision', payload, key);
    expect(await command('provision', payload, key)).toEqual(provision);
    expect(await command('provision', payload)).toEqual(provision);
    await expect(
      command('provision', { ...payload, clinicName: 'different' }, key)
    ).rejects.toThrow(/conflict/i);
    for (const table of [
      'providers',
      'organisations',
      'clinics',
      'provider_clinics',
      'digital_clinics',
      'trial_entitlements',
    ]) {
      expect(
        (
          await fixture
            .sql()
            .query<{ n: number }>(
              `select count(*)::int n from whatsmedi_${table}`
            )
        ).rows[0].n
      ).toBe(1);
    }
    expect(
      (
        await fixture
          .sql()
          .query<{ days: number }>(
            'select (extract(epoch from ends_at-starts_at)/86400)::int days from whatsmedi_trial_entitlements'
          )
      ).rows[0].days
    ).toBe(15);
    const configured = await command('service', {
      providerId: provision.providerId,
      clinicId: provision.clinicId,
      name: 'SYNTHETIC Consultation',
    });
    serviceId = configured.serviceId;
  });
  it('creates canonical patient, CRM conversation and durable journey exactly once per command', async () => {
    const key = randomUUID(),
      payload = { phone: '919900000002', name: 'SYNTHETIC Patient' };
    entry = await command('entry', payload, key);
    expect(await command('entry', payload, key)).toEqual(entry);
    await expect(transition('INTAKE')).rejects.toThrow(/consent/i);
    for (const purpose of [
      'care_coordination',
      'appointment_booking',
      'follow_up',
    ])
      await command('consent', {
        personId: entry.personId,
        purpose,
        channel: 'synthetic_fixture',
        evidenceReference: 'fixture-recorded-permission',
      });
    expect(
      (await patient360(fixture.db, actor, entry.personId)).contacts[0].id
    ).toBe(entry.contactId);
  });
  it('denies cross-account access, rejects invalid transitions and rolls back invalid needs', async () => {
    await expect(
      operate(fixture.db, outsider, randomUUID(), 'transition', {
        journeyId: entry.journeyId,
        state: 'INTAKE',
      })
    ).rejects.toThrow(/entitlement|outside account/i);
    await expect(transition('CLOSED')).rejects.toThrow(/transition/i);
    await transition('INTAKE');
    await expect(
      transition('NEED_IDENTIFIED', { description: '' })
    ).rejects.toThrow();
    expect(
      (await patient360(fixture.db, actor, entry.personId)).journeys[0].state
    ).toBe('INTAKE');
    await transition('NEED_IDENTIFIED', {
      description: 'SYNTHETIC consultation request',
    });
    await expect(
      transition('SERVICE_SELECTED', { serviceId: randomUUID() })
    ).rejects.toThrow(/service/i);
    await transition('SERVICE_SELECTED', { serviceId });
  });
  it('consent revocation blocks booking and restored consent permits only a pending appointment', async () => {
    await command('revoke', {
      personId: entry.personId,
      purpose: 'appointment_booking',
      channel: 'synthetic_fixture',
      evidenceReference: 'revocation',
    });
    await expect(
      transition('ACTION_PENDING', { scheduledAt: '2026-10-01T10:00:00Z' })
    ).rejects.toThrow(/consent/i);
    await command('consent', {
      personId: entry.personId,
      purpose: 'appointment_booking',
      channel: 'synthetic_fixture',
      evidenceReference: 'new-permission',
    });
    const key = randomUUID(),
      payload = {
        journeyId: entry.journeyId,
        state: 'ACTION_PENDING',
        scheduledAt: '2026-10-01T10:00:00Z',
      };
    const first = await command('transition', payload, key);
    expect(await command('transition', payload, key)).toEqual(first);
    const view = await patient360(fixture.db, actor, entry.personId);
    expect(view.appointments).toHaveLength(1);
    expect(view.appointments[0].metadata).toMatchObject({
      bookingState: 'pending',
      externalConfirmation: false,
    });
  });
  it('records communication against a canonical message; no delivered or automated-care claim', async () => {
    const queued = await command('communicate', {
      journeyId: entry.journeyId,
      content: 'SYNTHETIC message',
      purpose: 'care_coordination',
    });
    await command('communication_claim', {
      journeyId: entry.journeyId,
      communicationId: queued.communicationId,
    });
    await expect(
      command('communication_claim', {
        journeyId: entry.journeyId,
        communicationId: queued.communicationId,
      })
    ).rejects.toThrow(/claimed/i);
    await expect(
      command('communication_result', {
        journeyId: entry.journeyId,
        communicationId: queued.communicationId,
        status: 'sent',
        messageId: randomUUID(),
      })
    ).rejects.toThrow(/message/i);
    const messageId = randomUUID();
    await fixture
      .sql()
      .query("insert into messages values($1,$2,'agent','sent')", [
        messageId,
        entry.conversationId,
      ]);
    await command('communication_result', {
      journeyId: entry.journeyId,
      communicationId: queued.communicationId,
      status: 'sent',
      messageId,
    });
    expect(
      (await patient360(fixture.db, actor, entry.personId)).communications[0]
        .status
    ).toBe('sent');
  });
  it('completes attributable operational action, follow-up and outcome with timeline and audit', async () => {
    await expect(transition('ACTION_COMPLETED')).rejects.toThrow(/result/i);
    await transition('ACTION_COMPLETED', {
      evidenceReference: 'SYNTHETIC staff attestation; no external fulfilment',
    });
    await transition('FOLLOW_UP_DUE', { scheduledAt: '2026-10-02T10:00:00Z' });
    await transition('FOLLOW_UP_COMPLETED', {
      evidenceReference: 'SYNTHETIC staff follow-up',
    });
    await transition('OUTCOME_RECORDED', {
      result: 'SYNTHETIC request resolved',
    });
    await transition('CLOSED');
    const view = await patient360(fixture.db, actor, entry.personId);
    expect(view.journeys[0].state).toBe('CLOSED');
    expect(view.steps.map((step) => step.state)).toEqual([
      'CREATED',
      'INTAKE',
      'NEED_IDENTIFIED',
      'SERVICE_SELECTED',
      'ACTION_PENDING',
      'ACTION_COMPLETED',
      'FOLLOW_UP_DUE',
      'FOLLOW_UP_COMPLETED',
      'OUTCOME_RECORDED',
      'CLOSED',
    ]);
    expect(view.tasks[0].status).toBe('completed');
    expect(view.followUps[0].status).toBe('completed');
    expect(view.outcomes).toHaveLength(1);
    expect(view.timeline.length).toBeGreaterThan(11);
    expect(view.audit.some((a) => a.action === 'gate2.transition')).toBe(true);
  });
  it('reopens the database and reconstructs Patient 360 and truthful trial metrics', async () => {
    await fixture.reopen();
    expect(
      (await patient360(fixture.db, actor, entry.personId)).journeys[0].state
    ).toBe('CLOSED');
    const { data, error } = await fixture.db.rpc(
      'whatsmedi_provider_experience',
      {
        p_account: actor.accountId,
        p_actor: actor.userId,
        p_action: 'ledger',
        p_input: { period: 'trial' },
      }
    );
    expect(error).toBeNull();
    expect(data.metrics).toEqual({
      patientsMessaged: 1,
      appointmentsRecorded: 1,
      appointmentsCompleted: 1,
      followUpsRecorded: 1,
      followUpsCompleted: 1,
    });
    expect(data.unsupported).toContain('revenueInfluenced');
    if (process.env.GATE2_CAPTURE_EVIDENCE === '1') {
      const context = await resolveProviderExperience(fixture.db, actor),
        ledger = await valueLedger(fixture.db, actor, 'trial');
      const dashboard = composeDashboard(context, ledger);
      const projection = await patient360(fixture.db, actor, entry.personId);
      const root = join(process.cwd(), 'docs/execution');
      await writeFile(
        join(root, 'batch2-durable-readback.json'),
        JSON.stringify(
          {
            capturedAt: new Date().toISOString(),
            environment:
              'local on-disk PostgreSQL/PGlite reopened before read-back',
            synthetic: true,
            externalMessaging:
              'canonical message fixture; external Meta not called',
            context,
            dashboard,
            patient: {
              state: projection.journeys[0].state,
              steps: projection.steps.map((s) => s.state),
              tasks: projection.tasks,
              appointments: projection.appointments,
              followUps: projection.followUps,
              outcomes: projection.outcomes,
              communications: projection.communications,
              timelineEvents: projection.timeline.length,
              auditEvents: projection.audit.length,
            },
          },
          null,
          2
        )
      );
      const { renderToStaticMarkup } = await import('react-dom/server');
      const { createElement } = await import('react');
      const { ProviderDashboard } =
        await import('@/app/provider/dashboard-view');
      const cssRoot = join(process.cwd(), '.next/static/chunks');
      const cssFiles = (await readdir(cssRoot)).filter((file) =>
        file.endsWith('.css')
      );
      const css = (
        await Promise.all(
          cssFiles.map((file) => readFile(join(cssRoot, file), 'utf8'))
        )
      ).join('\n');
      const html = renderToStaticMarkup(
        createElement(ProviderDashboard, { context, dashboard })
      );
      await writeFile(
        join(root, 'provider-demonstration.html'),
        `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WhatsMedi One — local SQL evidence</title><style>${css}</style></head><body style="font-family:system-ui;background:#f8fafc;color:#0f172a"><div style="background:#fef3c7;padding:14px;text-align:center">LOCAL SQL EVIDENCE · Synthetic records · Database reopened before rendering · Live Supabase E2E not proven</div><main class="mx-auto max-w-6xl space-y-6 px-5 py-8">${html}</main></body></html>`
      );
    }
  }, 30000);
  it('rolls back partial provider provisioning when an existing organisation conflicts', async () => {
    await fixture
      .sql()
      .query(
        "insert into whatsmedi_organisations(account_id,name) values($1,'SYNTHETIC conflicting organisation')",
        [outsider.accountId]
      );
    await expect(
      operate(fixture.db, outsider, randomUUID(), 'provision', {
        displayName: 'SYNTHETIC',
        organisationName: 'duplicate',
        clinicName: 'SYNTHETIC',
      })
    ).rejects.toThrow();
    expect(
      (
        await fixture
          .sql()
          .query<{ n: number }>(
            'select count(*)::int n from contacts where account_id=$1',
            [outsider.accountId]
          )
      ).rows[0].n
    ).toBe(0);
    expect(
      (
        await fixture
          .sql()
          .query<{ n: number }>(
            'select count(*)::int n from whatsmedi_providers where account_id=$1',
            [outsider.accountId]
          )
      ).rows[0].n
    ).toBe(0);
  });
  it('persists the ACTION_FAILED branch and still requires follow-up and outcome', async () => {
    const other = await command('entry', {
      name: 'SYNTHETIC unsuccessful request',
      phone: '919900000003',
    });
    for (const purpose of [
      'care_coordination',
      'appointment_booking',
      'follow_up',
    ])
      await command('consent', {
        personId: other.personId,
        purpose,
        channel: 'synthetic_fixture',
        evidenceReference: 'fixture-permission',
      });
    const advance = (state: string, payload: Record<string, unknown> = {}) =>
      command('transition', { journeyId: other.journeyId, state, ...payload });
    await advance('INTAKE');
    await advance('NEED_IDENTIFIED', {
      description: 'SYNTHETIC failed request',
    });
    await advance('SERVICE_SELECTED', { serviceId });
    await advance('ACTION_PENDING', { scheduledAt: '2026-10-01T11:00:00Z' });
    await advance('ACTION_FAILED', {
      evidenceReference: 'SYNTHETIC staff-recorded failure',
    });
    await expect(advance('CLOSED')).rejects.toThrow(/transition/i);
    await advance('FOLLOW_UP_DUE', { scheduledAt: '2026-10-02T11:00:00Z' });
    await advance('FOLLOW_UP_COMPLETED', {
      evidenceReference: 'SYNTHETIC completion',
    });
    await advance('OUTCOME_RECORDED', { result: 'SYNTHETIC unable to fulfil' });
    await advance('CLOSED');
    const view = await patient360(fixture.db, actor, other.personId);
    expect(view.appointments[0].status).toBe('cancelled');
    expect(view.steps.some((s) => s.state === 'ACTION_FAILED')).toBe(true);
    await command('revoke', {
      personId: other.personId,
      purpose: 'care_coordination',
      channel: 'synthetic_fixture',
      evidenceReference: 'revoked',
    });
    await expect(patient360(fixture.db, actor, other.personId)).rejects.toThrow(
      /consent/i
    );
  });
});
