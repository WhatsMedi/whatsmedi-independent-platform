import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { IdentityService } from '../identity/service';
import { SupabaseIdentityRepository } from '../identity/supabase-repository';
import { handleWhatsAppHealthRequest } from '../agent-runtime/whatsapp-health-adapter';
import { createWhatsMediGate1ProductionRuntime } from './gate-1-production-runtime';

// Live repository persistence boundary. Synthetic fixture only; no messages,
// external provider calls, API keys, or real patient consent are created.
describe('Gate 1 live Supabase production composition', () => {
  it('persists the application chain and replays across independent runtimes without duplicate writes', async () => {
    const db = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
    const seed = await db
      .from('contacts')
      .select('account_id,user_id')
      .limit(1)
      .single();
    expect(seed.error).toBeNull();
    const accountId = seed.data!.account_id;
    const contactId = randomUUID();
    const correlationId = 'gate1-synthetic-' + randomUUID();
    const phone = '1555' + Date.now().toString().slice(-9);
    let personId: string | undefined;
    let executionId: string | undefined;
    const created = await db
      .from('contacts')
      .insert({
        id: contactId,
        account_id: accountId,
        user_id: seed.data!.user_id,
        phone,
        name: correlationId,
      });
    expect(created.error).toBeNull();
    try {
      const identity = new IdentityService(new SupabaseIdentityRepository(db));
      const contact = {
        accountId,
        externalContactId: contactId,
        phone,
        name: correlationId,
      };
      const resolved = await identity.resolveWhatsMediContact(contact);
      expect(resolved.isNewPerson).toBe(true);
      personId = resolved.person.id;
      const membership = await db
        .from('whatsmedi_person_accounts')
        .upsert(
          { account_id: accountId, person_id: personId, status: 'active' },
          { onConflict: 'account_id,person_id' }
        );
      expect(membership.error).toBeNull();
      const consent = await db
        .from('whatsmedi_person_authorizations')
        .insert({
          account_id: accountId,
          person_id: personId,
          actor_type: 'patient',
          actor_id: personId,
          purpose: 'appointment_booking',
          relationship: 'self',
          status: 'active',
        });
      expect(consent.error).toBeNull();
      const input = {
        contact,
        actorId: contactId,
        correlationId,
        idempotencyKey: correlationId,
        actionId: 'appointment.create',
        providerId: randomUUID(),
        scheduledAt: new Date(Date.now() + 86400000).toISOString(),
        appointmentType: 'gate1_synthetic_do_not_book',
        userConfirmed: true,
      };
      const response = await handleWhatsAppHealthRequest(
        db,
        identity,
        contact,
        {
          accountId,
          actorType: 'patient',
          actorId: contactId,
          correlationId,
          message:
            'appointment.request ' +
            JSON.stringify({ ...input, confirmed: true }),
        }
      );
      expect(response.status).toBe('completed');
      const saved = await db
        .from('whatsmedi_action_executions')
        .select('*')
        .eq('account_id', accountId)
        .eq('idempotency_key', correlationId)
        .single();
      expect(saved.error).toBeNull();
      executionId = saved.data!.id;
      expect(saved.data!.result).toMatchObject({
        status: 'completed',
        data: { status: 'pending', personId },
        followUpId: executionId,
      });
      const replays = await Promise.all([
        createWhatsMediGate1ProductionRuntime({ db }).execute(input),
        createWhatsMediGate1ProductionRuntime({ db }).execute(input),
      ]);
      for (const replay of replays) expect(replay).toEqual(saved.data!.result);
      const appointment = await db
        .from('whatsmedi_appointments')
        .select('*')
        .eq('account_id', accountId)
        .eq('person_id', personId);
      expect(appointment.error).toBeNull();
      expect(appointment.data).toHaveLength(1);
      expect(appointment.data![0]).toMatchObject({
        id: executionId,
        status: 'scheduled',
        contact_id: contactId,
      });
      const follow = await db
        .from('whatsmedi_follow_ups')
        .select('*')
        .eq('account_id', accountId)
        .eq('person_id', personId);
      expect(follow.error).toBeNull();
      expect(follow.data).toHaveLength(1);
      expect(follow.data![0]).toMatchObject({
        id: executionId,
        appointment_id: executionId,
        follow_up_type: 'provider_confirmation',
      });
      const events = await db
        .from('whatsmedi_ai_audit')
        .select('action,metadata')
        .eq('account_id', accountId)
        .eq('correlation_id', correlationId);
      expect(events.error).toBeNull();
      expect(
        events.data!.filter((e) => e.action === 'healthcare.action.finished')
      ).toHaveLength(1);
      const finished = events.data!.find(
        (e) => e.action === 'healthcare.action.finished'
      )!.metadata;
      expect(finished).toMatchObject({
        personId,
        actorId: personId,
        executionId,
        followUpId: executionId,
      });
      expect(finished.trace.map((e: { stage: string }) => e.stage)).toEqual(
        expect.arrayContaining([
          'identity',
          'consent',
          'health_context',
          'medcaregpt',
          'agent',
          'policy',
          'action_executor',
          'provider_result',
          'result',
          'follow_up',
          'audit',
        ])
      );
      const revoked = await db
        .from('whatsmedi_person_authorizations')
        .update({ status: 'revoked' })
        .eq('account_id', accountId)
        .eq('person_id', personId);
      expect(revoked.error).toBeNull();
      expect(
        (await createWhatsMediGate1ProductionRuntime({ db }).execute(input))
          .status
      ).toBe('rejected');
      console.log(
        'GATE1_LIVE_PROOF ' +
          JSON.stringify({
            correlationId,
            executionId,
            identityReadBack: true,
            consentReadBack: true,
            providerStatus: 'pending',
            actionReadBack: true,
            followUpReadBack: true,
            auditReadBack: true,
            duplicateWrites: 0,
            revokedConsentDenied: true,
          })
      );
    } finally {
      // Every deletion is bounded to this randomly identified synthetic fixture.
      // Resolve an execution ID even when an assertion after execution failed.
      const rows = await db
        .from('whatsmedi_action_executions')
        .select('id')
        .eq('account_id', accountId)
        .eq('idempotency_key', correlationId);
      expect(rows.error).toBeNull();
      executionId ??= rows.data?.[0]?.id;
      if (executionId) {
        expect(
          (
            await db
              .from('whatsmedi_follow_ups')
              .delete()
              .eq('account_id', accountId)
              .eq('id', executionId)
          ).error
        ).toBeNull();
        expect(
          (
            await db
              .from('whatsmedi_appointments')
              .delete()
              .eq('account_id', accountId)
              .eq('id', executionId)
          ).error
        ).toBeNull();
        expect(
          (
            await db
              .from('whatsmedi_action_executions')
              .delete()
              .eq('account_id', accountId)
              .eq('id', executionId)
          ).error
        ).toBeNull();
      }
      expect(
        (
          await db
            .from('whatsmedi_ai_audit')
            .delete()
            .eq('account_id', accountId)
            .eq('correlation_id', correlationId)
        ).error
      ).toBeNull();
      if (personId) {
        expect(
          (
            await db
              .from('whatsmedi_person_authorizations')
              .delete()
              .eq('account_id', accountId)
              .eq('person_id', personId)
          ).error
        ).toBeNull();
        expect(
          (
            await db
              .from('whatsmedi_person_accounts')
              .delete()
              .eq('account_id', accountId)
              .eq('person_id', personId)
          ).error
        ).toBeNull();
        expect(
          (
            await db
              .from('whatsmedi_wacrm_contact_mappings')
              .delete()
              .eq('account_id', accountId)
              .eq('wacrm_contact_id', contactId)
          ).error
        ).toBeNull();
        expect(
          (
            await db
              .from('whatsmedi_whatsapp_identities')
              .delete()
              .eq('account_id', accountId)
              .eq('person_id', personId)
          ).error
        ).toBeNull();
        expect(
          (await db.from('whatsmedi_persons').delete().eq('id', personId)).error
        ).toBeNull();
      }
      expect(
        (
          await db
            .from('contacts')
            .delete()
            .eq('account_id', accountId)
            .eq('id', contactId)
        ).error
      ).toBeNull();
    }
  }, 60000);
});
