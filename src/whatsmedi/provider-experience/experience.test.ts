import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { randomUUID, createHash } from 'node:crypto';
import { createOperationalDatabase } from '@/whatsmedi/operations/testing/database';
import {
  authorizeAccountAccess,
  type AccountAuthorization,
} from '@/whatsmedi/operations/account-authorization';
import { operate, patient360 } from '@/whatsmedi/operations/service';
import {
  resolveProviderExperience,
  valueLedger,
  experience,
  createProviderHandoff,
  consumeProviderHandoff,
  recognisedProviderSummary,
} from './service';
import { composeDashboard, PROVIDER_COMPOSITIONS } from './composer';
describe('WhatsMedi One provider context, authorization, handoff and value foundation', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
  const ownerIds = { accountId: randomUUID(), userId: randomUUID() };
  const staffIds = { accountId: ownerIds.accountId, userId: randomUUID() };
  const strangerIds = { accountId: randomUUID(), userId: randomUUID() };
  let owner: AccountAuthorization;
  let staff: AccountAuthorization;
  let stranger: AccountAuthorization;
  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    for (const actor of [ownerIds, staffIds, strangerIds])
      await fixture
        .sql()
        .query("insert into auth.users values($1,'919988880001',now())", [
          actor.userId,
        ]);
    for (const actor of [ownerIds, strangerIds])
      await fixture
        .sql()
        .query('insert into accounts(id,owner_user_id) values($1,$2)', [
          actor.accountId,
          actor.userId,
        ]);
    for (const actor of [ownerIds, staffIds, strangerIds])
      await fixture
        .sql()
        .query('insert into profiles values($1,$2,$3)', [
          actor.userId,
          actor.accountId,
          actor === staffIds ? 'agent' : 'owner',
        ]);
    owner = await authorizeAccountAccess(fixture.db, {
      userId: ownerIds.userId,
      requestedAccountId: ownerIds.accountId,
      minimumRole: 'agent',
    });
    staff = await authorizeAccountAccess(fixture.db, {
      userId: staffIds.userId,
      requestedAccountId: staffIds.accountId,
      minimumRole: 'agent',
    });
    stranger = await authorizeAccountAccess(fixture.db, {
      userId: strangerIds.userId,
      requestedAccountId: strangerIds.accountId,
      minimumRole: 'agent',
    });
    await operate(fixture.db, owner, randomUUID(), 'provision', {
      displayName: 'SYNTHETIC Provider',
      organisationName: 'SYNTHETIC Organisation',
      clinicName: 'SYNTHETIC Clinic',
      providerType: 'DOCTOR',
    });
  }, 30000);
  afterAll(async () => {
    if (fixture) await fixture.close();
  });
  it('resolves canonical provider, organisation, membership, classification, permissions and entitlement', async () => {
    const context = await resolveProviderExperience(fixture.db, owner);
    expect(context.providerId).toBeTruthy();
    expect(context.organisationId).toBeTruthy();
    expect(context.role).toBe('owner');
    expect(context.providerType).toBe('DOCTOR');
    expect(context.permissions).toContain('finance:read');
    expect(context.entitlements.digitalClinic).toBe(true);
    expect(context.activatedCapabilities).toEqual({
      crm: true,
      caredesk: true,
    });
  });
  it.each(Object.keys(PROVIDER_COMPOSITIONS))(
    'composes %s without inventing operational engines',
    async (type) => {
      const context = {
        ...(await resolveProviderExperience(fixture.db, owner)),
        providerType: type,
      };
      const dashboard = composeDashboard(context, null);
      expect(dashboard.title).toBe(PROVIDER_COMPOSITIONS[type].title);
      expect(dashboard.unavailable).toEqual(
        PROVIDER_COMPOSITIONS[type].unavailable
      );
      expect(dashboard.intelligenceBriefing.status).toBe('not_available');
    }
  );
  it('filters expired activation and announcements', async () => {
    const context = await resolveProviderExperience(fixture.db, owner);
    context.entitlements.digitalClinic = false;
    const dashboard = composeDashboard(context, null);
    expect(dashboard.quickActions).toEqual([]);
    expect(dashboard.whatsNew).toEqual([]);
    expect(dashboard.summaryCards).toEqual([]);
  });
  it.each(['front_desk', 'accounts', 'lab_technician'])(
    'denies clinical reads and writes for %s in the server database',
    async (role) => {
      await experience(fixture.db, owner, 'assign_role', {
        userId: staff.userId,
        role,
      });
      await expect(patient360(fixture.db, staff, randomUUID())).rejects.toThrow(
        /permission/i
      );
      await expect(
        operate(fixture.db, staff, randomUUID(), 'consent', {})
      ).rejects.toThrow(/permission/i);
      const context = await resolveProviderExperience(fixture.db, staff);
      expect(context.role).toBe(role);
      expect(composeDashboard(context, null).quickActions).toEqual([]);
      if (role !== 'accounts')
        await expect(
          valueLedger(fixture.db, staff, '7d', true)
        ).rejects.toThrow(/permission/i);
    }
  );
  it('denies a service client that was not granted application authorization', async () => {
    await expect(
      resolveProviderExperience(fixture.db, {
        accountId: owner.accountId,
        userId: stranger.userId,
      } as never)
    ).rejects.toThrow(/authorization/i);
    const audit = await fixture
      .sql()
      .query<{ n: number }>(
        "select count(*)::int n from whatsmedi_ai_audit where action='gate2.provider.context' and metadata->>'actorId'=$1",
        [stranger.userId]
      );
    expect(audit.rows[0].n).toBe(0);
  });
  it('gives a resolved provider aggregate-only summary and denies unverified staff recognition', async () => {
    const summary = await recognisedProviderSummary(fixture.db, owner);
    expect(summary.requiresAuthentication).toBe(true);
    expect(Object.keys(summary).sort()).toEqual([
      'counts',
      'requiresAuthentication',
      'workspace',
    ]);
    await expect(recognisedProviderSummary(fixture.db, staff)).rejects.toThrow(
      /verified/i
    );
  });
  it('binds short-lived handoff to authenticated actor/account and consumes once', async () => {
    const handoff = await createProviderHandoff(
        fixture.db,
        owner,
        '/provider/patients'
      ),
      token = handoff.url.split('#')[1];
    expect(handoff.expiresInSeconds).toBe(300);
    await expect(
      consumeProviderHandoff(fixture.db, staff, token)
    ).rejects.toThrow(/handoff/i);
    await expect(
      consumeProviderHandoff(fixture.db, stranger, token)
    ).rejects.toThrow();
    expect(await consumeProviderHandoff(fixture.db, owner, token)).toEqual({
      destination: '/provider/patients',
    });
    await expect(
      consumeProviderHandoff(fixture.db, owner, token)
    ).rejects.toThrow(/handoff/i);
  });
  it('rejects expired, invalid and external destinations', async () => {
    const handoff = await createProviderHandoff(fixture.db, owner, '/provider');
    const token = handoff.url.split('#')[1];
    await fixture
      .sql()
      .query(
        "update whatsmedi_provider_handoffs set expires_at=now()-interval '1 second' where token_hash=$1",
        [createHash('sha256').update(token).digest('hex')]
      );
    await expect(
      consumeProviderHandoff(fixture.db, owner, token)
    ).rejects.toThrow(/handoff/i);
    await expect(
      consumeProviderHandoff(fixture.db, owner, 'bad')
    ).rejects.toThrow(/handoff/i);
    await expect(
      createProviderHandoff(fixture.db, owner, 'https://example.invalid')
    ).rejects.toThrow();
    await expect(
      createProviderHandoff(fixture.db, owner, '/wacrm/dashboard')
    ).rejects.toThrow(/WhatsMedi-only/i);
  });
  it('rejects unsupported value attribution and never counts unaudited revenue', async () => {
    const ledger = await valueLedger(fixture.db, owner, 'trial', true);
    expect(ledger.financialMetrics?.status).toBe('no_attributable_evidence');
    expect(ledger.metrics).not.toHaveProperty('appointmentsGenerated');
    await expect(
      fixture
        .sql()
        .query(
          "insert into whatsmedi_value_events(account_id,organisation_id,operational_event_id,event_type,source,occurred_at,actor_id,correlation_id,attribution_method,evidence) select account_id,(select id from whatsmedi_organisations limit 1),id,'revenue.influenced','test',now(),recorded_by,'bad','recorded_activity','{}' from whatsmedi_health_events limit 1"
        )
    ).rejects.toThrow();
  });
  it('enforces custom period bounds and permits empty past read-back', async () => {
    const result = await valueLedger(fixture.db, owner, 'custom', false, {
      start: '2000-01-01T00:00:00Z',
      end: '2000-01-02T00:00:00Z',
    });
    expect(Object.values(result.metrics).every((v) => v === 0)).toBe(true);
    await expect(
      valueLedger(fixture.db, owner, 'custom', false, {
        start: '2026-01-02',
        end: '2026-01-01',
      })
    ).rejects.toThrow(/period/i);
  });
  it('revoked trial disables server operations without resetting the trial on provisioning replay', async () => {
    await fixture
      .sql()
      .query(
        "update whatsmedi_trial_entitlements set status='revoked' where account_id=$1",
        [owner.accountId]
      );
    await expect(
      operate(fixture.db, owner, randomUUID(), 'entry', {
        name: 'SYNTHETIC blocked',
        phone: '919988889999',
      })
    ).rejects.toThrow(/entitlement/i);
    await operate(fixture.db, owner, randomUUID(), 'provision', {
      displayName: 'SYNTHETIC Provider',
      organisationName: 'SYNTHETIC Organisation',
      clinicName: 'SYNTHETIC Clinic',
      providerType: 'DOCTOR',
    });
    expect(
      (await resolveProviderExperience(fixture.db, owner)).entitlements
        .digitalClinic
    ).toBe(false);
  });
});
