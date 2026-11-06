import { afterEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { IdentityService } from '../identity/service';
import { SupabaseIdentityRepository } from '../identity/supabase-repository';
import { handleWhatsAppHealthRequest } from '../agent-runtime/whatsapp-health-adapter';
import { ClinicalAgentModel } from '../health-ai/clinical-agent-model';
import { InMemoryAgentAuditSink } from '../agent-runtime/audit';
import { createWhatsMediGate1ProductionRuntime } from './gate-1-production-runtime';
import { WhatsMediCrmAppointmentAdapter } from './whatsmedi-crm-appointment-adapter';

// Real production composition and repositories, with DB transport and model
// I/O substituted. This is bounded integration proof, not live provider proof.
function fixture(active = true) {
  const calls: string[] = [];
  const transport = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const table = url.pathname.split('/').at(-1)!;
      calls.push(table);
      if (table === 'whatsmedi_ai_audit' && init?.method === 'POST') return new Response(null, { status: 201 });
      if (table === 'resolve_whatsmedi_identity') {
        expect(JSON.parse(String(init?.body))).toMatchObject({
          p_account_id: 'account-1',
          p_wacrm_contact_id: 'contact-1',
        });
        return Response.json({
          person_id: 'person-1',
          identity_id: 'identity-1',
          identity_account_id: 'account-1',
          identity_person_id: 'person-1',
          identity_status: 'active',
          identity_source: 'whatsapp',
          mapping_id: 'mapping-1',
          mapping_account_id: 'account-1',
          mapping_wacrm_contact_id: 'contact-1',
          mapping_person_id: 'person-1',
          mapping_whatsapp_identity_id: 'identity-1',
        });
      }
      expect(url.searchParams.get('account_id')).toBe('eq.account-1');
      expect(url.searchParams.get('person_id')).toBe('eq.person-1');
      if (table === 'whatsmedi_person_accounts')
        return Response.json({ status: active ? 'active' : 'inactive' });
      if (table === 'whatsmedi_person_authorizations')
        return Response.json(null);
      if (table === 'whatsmedi_health_conditions')
        return Response.json([
          {
            id: 'condition-1',
            display_text: 'Synthetic authorized context',
            source: 'self_reported',
            source_reference: null,
            verification_status: 'unverified',
            recorded_at: '2026-09-26T00:00:00Z',
          },
        ]);
      if (table.startsWith('whatsmedi_health_')) return Response.json([]);
      throw new Error('Unexpected DB operation: ' + table);
    }
  );
  const db = createClient('https://gate1.invalid', 'test-key', {
    global: { fetch: transport },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return {
    db,
    calls,
    identity: new IdentityService(new SupabaseIdentityRepository(db)),
  };
}
const contact = {
  accountId: 'account-1',
  externalContactId: 'contact-1',
  phone: '15551234567',
};
const request = {
  accountId: 'account-1',
  actorType: 'patient' as const,
  actorId: 'contact-1',
  message: 'Explain my context',
  correlationId: 'gate1-deterministic',
};
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('Gate 1 existing production composition (bounded proof)', () => {
  it('resolves identity, authorizes the patient, reads context, runs the agent and records its result', async () => {
    const f = fixture();
    const model = vi
      .spyOn(ClinicalAgentModel.prototype, 'generate')
      .mockResolvedValue({ text: 'Synthetic explanation' });
    const audit = vi.spyOn(InMemoryAgentAuditSink.prototype, 'record');
    const result = await handleWhatsAppHealthRequest(
      f.db,
      f.identity,
      contact,
      request
    );
    expect(result).toMatchObject({
      status: 'completed',
      message: 'Synthetic explanation',
      correlationId: request.correlationId,
      actions: [],
    });
    expect(f.calls.slice(0, 2)).toEqual([
      'resolve_whatsmedi_identity',
      'whatsmedi_person_accounts',
    ]);
    expect(model).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        systemPrompt: expect.stringContaining('Synthetic authorized context'),
        userMessage: request.message,
      })
    );
    expect(audit).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        status: 'completed',
        metadata: expect.objectContaining({
          actorId: 'person-1',
          correlationId: request.correlationId,
        }),
      })
    );
    // Read back the real transient sink, without claiming durable persistence.
    expect(
      (audit.mock.instances[0] as InMemoryAgentAuditSink).getEvents()
    ).toHaveLength(1);
  });
  it('blocks inactive membership before clinical reads or model invocation', async () => {
    const f = fixture(false);
    const model = vi.spyOn(ClinicalAgentModel.prototype, 'generate');
    const audit = vi.spyOn(InMemoryAgentAuditSink.prototype, 'record');
    const result = await handleWhatsAppHealthRequest(
      f.db,
      f.identity,
      contact,
      request
    );
    expect(result.status).toBe('blocked');
    expect(f.calls).toEqual([
      'resolve_whatsmedi_identity',
      'whatsmedi_person_accounts',
    ]);
    expect(model).not.toHaveBeenCalled();
    expect(
      (audit.mock.instances[0] as InMemoryAgentAuditSink).getEvents()[0].status
    ).toBe('blocked');
  });
  it('rejects cross-account input before identity I/O', async () => {
    const f = fixture();
    await expect(
      handleWhatsAppHealthRequest(f.db, f.identity, contact, {
        ...request,
        accountId: 'other',
      })
    ).rejects.toThrow('account');
    expect(f.calls).toEqual([]);
  });
  it('does not translate an unrelated actor into the patient', async () => {
    const f = fixture();
    await expect(
      handleWhatsAppHealthRequest(f.db, f.identity, contact, {
        ...request,
        actorId: 'other',
      })
    ).rejects.toThrow('Patient actor');
    expect(f.calls).toEqual(['resolve_whatsmedi_identity']);
  });
  it('keeps delegated authorization distinct from patient self-access', async () => {
    const f = fixture();
    const model = vi.spyOn(ClinicalAgentModel.prototype, 'generate');
    const result = await handleWhatsAppHealthRequest(
      f.db,
      f.identity,
      contact,
      { ...request, actorType: 'caregiver', actorId: 'caregiver-1' }
    );
    expect(result.status).toBe('blocked');
    expect(f.calls).toContain('whatsmedi_person_authorizations');
    expect(model).not.toHaveBeenCalled();
  });
  it('blocks the production action root when appointment consent is absent', async () => {
    const f = fixture();
    const provider = vi.spyOn(
      WhatsMediCrmAppointmentAdapter.prototype,
      'create'
    );
    const runtime = createWhatsMediGate1ProductionRuntime({ db: f.db });
    const result = await runtime.execute({
      contact, actorId: contact.externalContactId,
      correlationId: 'gate1-action', idempotencyKey: 'gate1-action',
      actionId: 'appointment.create', userConfirmed: true,
      providerId: 'provider-1', scheduledAt: '2026-10-01T10:00:00Z', appointmentType: 'consultation',
    });
    expect(result.status).toBe('rejected');
    expect(result.audit).toMatchObject({
      status: 'rejected',
      personId: 'person-1',
      correlationId: 'gate1-action',
    });
    expect(provider).not.toHaveBeenCalled();
  });
});
