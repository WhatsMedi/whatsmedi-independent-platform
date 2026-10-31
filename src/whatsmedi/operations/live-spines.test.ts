import { describe, it, expect, vi } from 'vitest';
import { assertIsolatedTestTarget } from './testing/production-target-guard';
import { createClient } from '@supabase/supabase-js';
import { randomUUID, randomInt } from 'node:crypto';
import { generateApiKey } from '@/lib/api-keys/keys';
import { encrypt } from '@/lib/whatsapp/encryption';
vi.mock('@/lib/whatsapp/meta-api', () => ({
  sendTextMessage: vi
    .fn()
    .mockImplementation(async () => ({
      messageId: `wamid.SYNTHETIC.${randomUUID()}`,
    })),
  sendMediaMessage: vi.fn(),
  sendInteractiveButtons: vi.fn(),
}));
import { POST as provisionRoute } from '@/app/api/provider/provision/route';
import {
  POST as journeyRoute,
  GET as patientRoute,
} from '@/app/api/v1/crm/journeys/route';
import { GET as experienceRoute } from '@/app/api/provider/experience/route';
import { POST as communicationRoute } from '@/app/api/v1/crm/communications/route';
import { authorizeAccountAccess } from './account-authorization';
import { patient360 } from './service';

describe('Gate 2 live Supabase integration — synthetic Auth provider, real routes/DB, mocked external Meta', () => {
  it('runs both spines, truthful ledger, negative isolation, replay, fresh read-back and cleanup', async () => {
    assertIsolatedTestTarget();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!,
      key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const db = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    // Fail explicitly before creating anything when the live migration is unavailable.
    const preflight = await db.rpc('whatsmedi_require_operator', {
      p_account: randomUUID(),
      p_actor: randomUUID(),
      p_owner: false,
    });
    expect(
      preflight.error?.code,
      'Live Gate 2 migration must be applied before E2E'
    ).toBe('42501');
    const marker = `gate2-${randomUUID()}`,
      phone = `919${randomInt(100000000, 999999999)}`;
    let userId = '',
      accountId = '';
    const personIds: string[] = [];
    const cleanup = async () => {
      if (accountId) {
        const mappings = await db
          .from('whatsmedi_person_accounts')
          .select('person_id')
          .eq('account_id', accountId);
        if (mappings.error) throw mappings.error;
        personIds.push(...(mappings.data ?? []).map((m) => m.person_id));
        for (const table of [
          'whatsmedi_provider_handoffs',
          'whatsmedi_staff_roles',
          'whatsmedi_operational_commands',
          'whatsmedi_value_events',
          'whatsmedi_journey_communications',
          'whatsmedi_outcomes',
          'whatsmedi_follow_ups',
          'whatsmedi_appointments',
          'whatsmedi_crm_actions',
          'whatsmedi_journey_steps',
          'whatsmedi_journeys',
          'whatsmedi_needs',
          'whatsmedi_consent_evidence',
          'whatsmedi_person_authorizations',
          'whatsmedi_health_events',
          'whatsmedi_ai_audit',
          'whatsmedi_services',
          'whatsmedi_digital_clinics',
          'whatsmedi_trial_entitlements',
          'whatsmedi_provider_clinics',
          'whatsmedi_providers',
          'whatsmedi_clinics',
          'whatsmedi_organisations',
        ]) {
          const deletion = await db
            .from(table)
            .delete()
            .eq('account_id', accountId);
          if (deletion.error) throw deletion.error;
        }
        const conversations = await db
          .from('conversations')
          .select('id')
          .eq('account_id', accountId);
        if (conversations.error) throw conversations.error;
        for (const c of conversations.data ?? []) {
          const r = await db
            .from('messages')
            .delete()
            .eq('conversation_id', c.id);
          if (r.error) throw r.error;
        }
        for (const table of [
          'conversations',
          'whatsmedi_wacrm_contact_mappings',
          'whatsmedi_whatsapp_identities',
          'whatsmedi_person_accounts',
          'contacts',
          'whatsapp_config',
          'api_keys',
        ]) {
          const r = await db.from(table).delete().eq('account_id', accountId);
          if (r.error) throw r.error;
        }
        for (const id of new Set(personIds)) {
          const r = await db.from('whatsmedi_persons').delete().eq('id', id);
          if (r.error) throw r.error;
        }
        const profile = await db
          .from('profiles')
          .delete()
          .eq('user_id', userId);
        if (profile.error) throw profile.error;
        const account = await db
          .from('accounts')
          .delete()
          .eq('id', accountId)
          .eq('owner_user_id', userId);
        if (account.error) throw account.error;
      }
      if (userId) {
        const r = await db.auth.admin.deleteUser(userId);
        if (r.error) throw r.error;
      }
    };
    try {
      const user = await db.auth.admin.createUser({
        email: `${marker}@example.invalid`,
        password: randomUUID() + randomUUID(),
        email_confirm: true,
        phone,
        phone_confirm: true,
        user_metadata: { full_name: 'SYNTHETIC Gate 2 provider' },
      });
      if (user.error) throw user.error;
      userId = user.data.user.id;
      const profile = await db
        .from('profiles')
        .select('account_id,account_role')
        .eq('user_id', userId)
        .single();
      if (profile.error) throw profile.error;
      accountId = profile.data.account_id;
      expect(profile.data.account_role).toBe('owner');
      const credential = generateApiKey();
      const savedKey = await db
        .from('api_keys')
        .insert({
          account_id: accountId,
          created_by: userId,
          name: marker,
          key_prefix: credential.prefix,
          key_hash: credential.hash,
          scopes: ['crm:read', 'crm:write'],
          expires_at: new Date(Date.now() + 3600000).toISOString(),
        });
      if (savedKey.error) throw savedKey.error;
      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${credential.plaintext}`,
      };
      const call = async (
        handler: (r: Request) => Promise<Response>,
        body: Record<string, unknown>,
        commandKey = randomUUID()
      ) => {
        const response = await handler(
          new Request('http://localhost/api/gate2', {
            method: 'POST',
            headers: { ...headers, 'Idempotency-Key': commandKey },
            body: JSON.stringify(body),
          })
        );
        const result = await response.json();
        expect(response.status, JSON.stringify(result)).toBe(200);
        return result.data as Record<string, string>;
      };
      const provisioningKey = randomUUID(),
        payload = {
          displayName: 'SYNTHETIC Provider',
          organisationName: marker,
          clinicName: 'SYNTHETIC Clinic',
          providerType: 'DOCTOR',
          channel: 'web',
        };
      const provider = await call(provisionRoute, payload, provisioningKey);
      expect(await call(provisionRoute, payload, provisioningKey)).toEqual(
        provider
      );
      const service = await call(journeyRoute, {
        operation: 'service',
        payload: {
          providerId: provider.providerId,
          clinicId: provider.clinicId,
          name: 'SYNTHETIC consultation',
        },
      });
      const entry = await call(journeyRoute, {
        operation: 'entry',
        payload: {
          phone: `919${randomInt(100000000, 999999999)}`,
          name: 'SYNTHETIC Patient',
        },
      });
      for (const purpose of [
        'care_coordination',
        'appointment_booking',
        'follow_up',
      ])
        await call(journeyRoute, {
          operation: 'consent',
          payload: {
            personId: entry.personId,
            purpose,
            channel: 'synthetic_fixture',
            evidenceReference: marker,
          },
        });
      const transition = async (
        state: string,
        extra: Record<string, unknown> = {}
      ) =>
        call(journeyRoute, {
          operation: 'transition',
          payload: { journeyId: entry.journeyId, state, ...extra },
        });
      await transition('INTAKE');
      await transition('NEED_IDENTIFIED', { description: 'SYNTHETIC request' });
      await transition('SERVICE_SELECTED', { serviceId: service.serviceId });
      const bookingKey = randomUUID(),
        booking = {
          operation: 'transition',
          payload: {
            journeyId: entry.journeyId,
            state: 'ACTION_PENDING',
            scheduledAt: new Date(Date.now() + 3600000).toISOString(),
          },
        };
      const bookings = await Promise.all([
        call(journeyRoute, booking, bookingKey),
        call(journeyRoute, booking, bookingKey),
      ]);
      expect(bookings[0]).toEqual(bookings[1]);
      const config = await db
        .from('whatsapp_config')
        .insert({
          account_id: accountId,
          user_id: userId,
          phone_number_id: 'synthetic-phone',
          waba_id: 'synthetic-waba',
          access_token: encrypt('synthetic-never-sent'),
          verify_token: encrypt('synthetic-verify'),
          status: 'connected',
        });
      if (config.error) throw config.error;
      const queued = await call(journeyRoute, {
        operation: 'communicate',
        payload: {
          journeyId: entry.journeyId,
          purpose: 'care_coordination',
          content: 'SYNTHETIC external send is mocked',
        },
      });
      expect(
        (
          await call(communicationRoute, {
            journeyId: entry.journeyId,
            communicationId: queued.communicationId,
          })
        ).status
      ).toBe('sent');
      await transition('ACTION_COMPLETED', {
        evidenceReference: 'SYNTHETIC staff attestation',
      });
      await transition('FOLLOW_UP_DUE', {
        scheduledAt: new Date(Date.now() + 7200000).toISOString(),
      });
      await transition('FOLLOW_UP_COMPLETED', {
        evidenceReference: 'SYNTHETIC staff follow-up',
      });
      await transition('OUTCOME_RECORDED', { result: 'SYNTHETIC resolved' });
      await transition('CLOSED');
      const fresh = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const projection = await patient360(
        fresh,
        await authorizeAccountAccess(fresh, {
          userId,
          requestedAccountId: accountId,
          minimumRole: 'agent',
        }),
        entry.personId
      );
      expect(projection.journeys[0].state).toBe('CLOSED');
      expect(projection.appointments).toHaveLength(1);
      expect(projection.outcomes).toHaveLength(1);
      expect(projection.audit.length).toBeGreaterThan(10);
      const ledgerResponse = await experienceRoute(
        new Request('http://localhost/api/provider/experience?period=trial', {
          headers,
        })
      );
      expect(ledgerResponse.status).toBe(200);
      const dashboard = (await ledgerResponse.json()).data.dashboard;
      expect(dashboard.valueLedger.metrics.patientsMessaged).toBe(1);
      expect(dashboard.valueLedger.metrics.appointmentsRecorded).toBe(1);
      expect(dashboard.valueLedger.metrics).not.toHaveProperty(
        'appointmentsGenerated'
      );
      const denied = await journeyRoute(
        new Request('http://localhost/api/v1/crm/journeys', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            accountId: randomUUID(),
            operation: 'entry',
            payload: {},
          }),
        })
      );
      expect(denied.status).toBe(403);
      await call(journeyRoute, {
        operation: 'revoke',
        payload: {
          personId: entry.personId,
          purpose: 'care_coordination',
          channel: 'synthetic_fixture',
          evidenceReference: 'revoked',
        },
      });
      expect(
        (
          await patientRoute(
            new Request(
              `http://localhost/api/v1/crm/journeys?personId=${entry.personId}`,
              { headers }
            )
          )
        ).status
      ).toBe(403);
      console.log(
        'Live integration: routes + Supabase + reopen/read-back + replay + consent revocation PASS. Synthetic Auth/mobile confirmation and mocked Meta; no external healthcare or SMS proof.'
      );
    } finally {
      await cleanup();
    }
    const remains = await db.from('accounts').select('id').eq('id', accountId);
    expect(remains.error).toBeNull();
    expect(remains.data).toEqual([]);
  }, 120000);
});
