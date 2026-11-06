import type { SupabaseClient } from '@supabase/supabase-js';
import type { IdentityService } from '../identity/service';
import { runWhatsMediHealthInformation } from './whatsapp-health-information';
import type { ExternalContactInput } from '../identity/types';
import type { WhatsAppHealthRequest } from './whatsapp-request';

export async function handleWhatsAppHealthRequest(
  db: SupabaseClient,
  identityService: IdentityService,
  input: ExternalContactInput,
  request: Omit<WhatsAppHealthRequest, 'personId'>
) {
  if (request.accountId !== input.accountId) {
    throw new Error(
      'WhatsApp identity account does not match the request account'
    );
  }

  // Explicit patient command on the existing signed WhatsApp application path.
  // Persisted consent is checked by the runtime; no message field grants it.
  if (/^appointment\.request(?:\s|$)/i.test(request.message)) {
    const { createWhatsMediGate1ProductionRuntime } = await import('../medcaregpt/gate-1-production-runtime');
    const { SupabaseAiUsageRepository } = await import('../ai-gateway/repository/usage-repository');
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(request.message.replace(/^appointment\.request\s*/i, ''));
      if (!body || typeof body !== 'object' || Array.isArray(body) || request.actorType !== 'patient') throw new Error('Invalid patient command');
    } catch {
      await new SupabaseAiUsageRepository(db).recordAudit({ accountId: request.accountId, correlationId: request.correlationId,
        action: 'healthcare.action.denied', metadata: { contactId: input.externalContactId, actorId: request.actorId, reason: 'Invalid appointment command' } });
      throw new Error('Invalid appointment request.');
    }
    const startedAt = new Date().toISOString();
    const result = await createWhatsMediGate1ProductionRuntime({ db }).execute({
      contact: input, actorId: request.actorId, correlationId: request.correlationId,
      idempotencyKey: typeof body.idempotencyKey === 'string' ? body.idempotencyKey : request.correlationId,
      actionId: typeof body.actionId === 'string' ? body.actionId : 'appointment.create',
      providerId: typeof body.providerId === 'string' ? body.providerId : '',
      scheduledAt: typeof body.scheduledAt === 'string' ? body.scheduledAt : '',
      appointmentType: typeof body.appointmentType === 'string' ? body.appointmentType : '',
      userConfirmed: body.confirmed === true,
    });
    return { agentId: 'appointment', correlationId: request.correlationId, startedAt, completedAt: new Date().toISOString(),
      status: result.status === 'completed' ? 'completed' as const : 'blocked' as const,
      message: result.message, actions: [{ capability: 'appointment.create' as const,
        status: result.status === 'completed' ? 'completed' as const : 'blocked' as const,
        referenceId: result.executionId ?? null, message: result.message }] };
  }

  const identity = await identityService.resolveWhatsMediContact(input);
  let actorId = request.actorId;
  // The verified webhook supplies the sender's CRM contact ID. Translate only
  // that identity (or the same canonical person), never an unrelated actor.
  if (request.actorType === 'patient') {
    if (actorId !== input.externalContactId && actorId !== identity.person.id) {
      throw new Error(
        'Patient actor does not match the resolved WhatsApp identity'
      );
    }
    if (
      identity.whatsappIdentity.status !== 'active' ||
      identity.mapping.accountId !== input.accountId ||
      identity.mapping.externalContactId !== input.externalContactId ||
      identity.mapping.personId !== identity.person.id ||
      identity.whatsappIdentity.accountId !== input.accountId ||
      identity.whatsappIdentity.personId !== identity.person.id ||
      identity.mapping.whatsappIdentityId !== identity.whatsappIdentity.id
    ) {
      throw new Error(
        'WhatsApp identity is inactive or its mapping is inconsistent'
      );
    }
    actorId = identity.person.id;
  }

  return runWhatsMediHealthInformation({
    db,
    accountId: request.accountId,
    personId: identity.person.id,
    actorType: request.actorType,
    actorId,
    message: request.message,
    correlationId: request.correlationId,
  });
}
