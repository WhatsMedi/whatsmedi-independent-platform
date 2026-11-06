import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { IdentityService } from '../identity/service';
import { SupabaseIdentityRepository } from '../identity/supabase-repository';
import type { ExternalContactInput } from '../identity/types';
import { SupabaseHealthContextRepository } from '../health-context/supabase-repository';
import { HealthContextService } from '../health-context/service';
import { HealthContextAccessPolicy } from '../health-context/access-policy';
import { HealthContextAuthorizationPolicy } from '../health-context/authorization-policy';
import { SupabaseAiUsageRepository } from '../ai-gateway/repository/usage-repository';
import { AgentRuntime } from '../agent-runtime/runtime';
import { AgentCapabilityGate } from '../agent-runtime/capability-gate';
import { InMemoryAgentRegistry } from '../agent-runtime/registry';
import { appointmentAgent } from '../agent-runtime/agents/appointment';
import { HealthcareActionCatalog } from './action-catalog';
import {
  ActionExecutor,
  ActionRegistry,
  type ActionResult,
} from './action-execution';
import { MedCareActionOrchestrator } from './action-orchestrator';
import { DeterministicAgentRouter } from './router';
import { InMemoryMedCareAgentRegistry } from './registry';
import { MedCareAgentFactory } from './factory';
import {
  createHealthcareActionHandlers,
  type AppointmentAdapter,
  type AppointmentRecord,
} from './healthcare-action-handlers';
import { WhatsMediCrmAppointmentAdapter } from './whatsmedi-crm-appointment-adapter';
import {
  interpretAppointmentContext,
  evaluateAppointmentNext,
  type NextCandidate,
  type NextOutcome,
} from './next';

export interface ProductionAppointmentRequest {
  contact: ExternalContactInput;
  actorId: string | null;
  correlationId: string;
  idempotencyKey: string;
  actionId: string;
  providerId: string;
  scheduledAt: string;
  appointmentType: string;
  userConfirmed: boolean;
  serviceId?: string;
  matchId?: string;
}
export type ProductionActionResult = ActionResult & {
  executionId?: string;
  followUpId?: string | null;
  next?: NextOutcome;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Used by the verified WhatsApp application boundary. Only infrastructure
 * (database client and provider adapter) may be replaced for integration tests. */
export function createWhatsMediGate1ProductionRuntime(
  options: {
    db?: SupabaseClient;
    appointments?: AppointmentAdapter;
    /** Additive operational workflow. Legacy Gate 1 behavior remains the default. */
    operational?: {
      context(
        input: ProductionAppointmentRequest,
        personId: string
      ): Promise<Record<string, unknown>>;
      finishRpc: 'finish_whatsmedi_gate4_action' | 'finish_whatsmedi_gate5_action';
      workflow?: 'gate4' | 'gate5';
    };
  } = {}
) {
  const db = options.db ?? supabaseAdmin();
  const identity = new IdentityService(new SupabaseIdentityRepository(db));
  const healthRepository = new SupabaseHealthContextRepository(db);
  const health = new HealthContextService(
    healthRepository,
    new HealthContextAccessPolicy(),
    new HealthContextAuthorizationPolicy(healthRepository)
  );
  const audit = new SupabaseAiUsageRepository(db);
  const provider =
    options.appointments ?? new WhatsMediCrmAppointmentAdapter(db);

  return {
    async execute(
      input: ProductionAppointmentRequest
    ): Promise<ProductionActionResult> {
      const trace: Record<string, unknown>[] = [];
      const event = (stage: string, details: Record<string, unknown> = {}) =>
        trace.push({ stage, at: new Date().toISOString(), ...details });
      let personId = '';
      let executionId: string | undefined = undefined;
      const result = (
        status: ActionResult['status'],
        message: string
      ): ProductionActionResult => ({
        actionId: input.actionId,
        status,
        message,
        correlationId: input.correlationId,
        idempotencyKey: input.idempotencyKey,
        executionId,
        audit: {
          actionId: input.actionId,
          capability: 'appointment.create',
          accountId: input.contact.accountId,
          personId,
          correlationId: input.correlationId,
          idempotencyKey: input.idempotencyKey,
          risk: 'moderate',
          status,
          timestamp: new Date().toISOString(),
        },
      });
      const reject = async (message: string) => {
        const denied = result('rejected', message);
        event('denied', { reason: message });
        await audit.recordAudit({
          accountId: input.contact.accountId,
          correlationId: input.correlationId,
          action: 'healthcare.action.denied',
          metadata: {
            actorId: input.actorId,
            personId: personId || null,
            contactId: input.contact.externalContactId,
            idempotencyKey: input.idempotencyKey,
            trace,
            result: denied,
          },
        });
        return denied;
      };

      // Identity and consent are reevaluated even on replay. No caller boolean
      // can grant consent; the persisted, purpose-scoped authorization is used.
      const resolved = await identity
        .resolveWhatsMediContact(input.contact)
        .catch(() => null);
      if (!resolved) return reject('Identity could not be established.');
      personId = resolved.person.id;
      const mapping = resolved.mapping;
      if (
        (input.actorId !== input.contact.externalContactId &&
          input.actorId !== personId) ||
        resolved.whatsappIdentity.status !== 'active' ||
        mapping.accountId !== input.contact.accountId ||
        mapping.personId !== personId ||
        mapping.externalContactId !== input.contact.externalContactId ||
        resolved.whatsappIdentity.accountId !== input.contact.accountId ||
        resolved.whatsappIdentity.personId !== personId ||
        mapping.whatsappIdentityId !== resolved.whatsappIdentity.id
      ) {
        return reject('Identity actor or channel mapping is invalid.');
      }
      event('identity', {
        personId,
        actorId: personId,
        contactId: mapping.externalContactId,
        identityId: resolved.whatsappIdentity.id,
      });
      const consent = await healthRepository.getAuthorization(
        input.contact.accountId,
        resolved.person.id,
        'patient',
        personId,
        'appointment_booking'
      );
      const expiry =
        consent?.expiresAt == null ? Infinity : Date.parse(consent.expiresAt);
      const permitted =
        consent?.status === 'active' &&
        consent.relationship === 'self' &&
        expiry > Date.now();
      event('consent', {
        permitted,
        status: consent?.status ?? 'absent',
        purpose: 'appointment_booking',
      });
      if (!permitted) return reject('Active appointment consent is required.');
      if (
        input.actionId !== 'appointment.create' ||
        input.userConfirmed !== true
      )
        return reject('Action or confirmation is not authorized.');
      if (
        !uuid.test(input.providerId) ||
        !input.appointmentType?.trim() ||
        !input.idempotencyKey?.trim() ||
        !input.correlationId?.trim() ||
        !/(Z|[+-]\d{2}:\d{2})$/i.test(input.scheduledAt) ||
        !Number.isFinite(Date.parse(input.scheduledAt))
      ) {
        return reject(
          'A provider UUID, appointment type, zoned date, correlation and idempotency key are required.'
        );
      }
      let context;
      try {
        context = await health.getContext({
          accountId: input.contact.accountId,
          personId: resolved.person.id,
          actorType: 'patient',
          actorId: personId,
          purpose: 'appointment_booking',
        });
      } catch {
        return reject('Health context access is not authorized.');
      }
      event('health_context', {
        domains: context.items.map((item) => item.domain),
      });
      if (options.operational) {
        try {
          const operationalContext = await options.operational.context(
            input,
            personId
          );
          // Health Context is deliberately immutable once its server-side
          // membership and consent proof has been attached. Operational
          // context is audit-only here; appointment interpretation consumes
          // the trusted health snapshot rather than mutating that authority.
          event('operational_context', operationalContext);
        } catch {
          return reject(
            'Authorized operational provider/service context is required.'
          );
        }
      }

      let next: NextCandidate | undefined;
      if (options.operational) {
        const interpretation = interpretAppointmentContext(context, input);
        next = evaluateAppointmentNext(interpretation, input);
        event('medcaregpt_interpretation', { interpretation });
        event('whatsmedi_next', { candidate: next });
        const policy = next.requirements.policy;
        if (
          policy.humanReviewRequired ||
          !permitted ||
          !input.userConfirmed ||
          next.sourceContext.personId !== personId ||
          next.proposedAction.actionId !== input.actionId
        )
          return reject(
            'Next requires current consent, confirmation and permitted action policy.'
          );
      }
      const managed = new InMemoryMedCareAgentRegistry();
      managed.register(
        new MedCareAgentFactory().create({
          definition: appointmentAgent,
          metadata: {
            domain: 'appointments',
            purpose: 'Governed appointment requests',
            owner: 'WhatsMedi',
            version: '1.0.0',
          },
          lifecycle: 'active',
        })
      );
      const router = new DeterministicAgentRouter(managed);
      const routingRequest = {
        intent: 'appointment',
        domain: 'appointments',
        purpose: 'appointment_booking',
        requiredCapability:
          next?.proposedAction.capability ?? 'appointment.create',
      };
      const selected = router.route(routingRequest).selectedAgent;
      if (!selected) return reject('No authorized appointment agent.');
      if (next && selected.definition.id !== next.targetAgent)
        return reject('Next target agent is not eligible.');
      event('medcaregpt', { agentId: selected.definition.id });
      const normalized = {
        providerId: next?.proposedAction.input.providerId ?? input.providerId,
        appointmentType:
          next?.proposedAction.input.appointmentType ??
          input.appointmentType.trim(),
        scheduledAt: next?.timing ?? new Date(input.scheduledAt).toISOString(),
        personId,
        ...(options.operational
          ? { workflow: options.operational.workflow ?? 'gate4', serviceId: input.serviceId,
              ...(options.operational.workflow === 'gate5' ? { matchId: input.matchId } : {}) }
          : {}),
      };
      const durableRequest = {
        accountId: input.contact.accountId,
        personId,
        contactId: mapping.externalContactId,
        actorId: personId,
        actionId: input.actionId,
        correlationId: input.correlationId,
        idempotencyKey: input.idempotencyKey,
        userConfirmed: true,
        input: normalized,
      };
      const fingerprint = createHash('sha256')
        .update(
          JSON.stringify({
            personId,
            actorId: personId,
        contactId: mapping.externalContactId,
            actionId: input.actionId,
            input: normalized,
          })
        )
        .digest('hex');
      const { data: claim, error: claimError } = await db.rpc(
        'claim_whatsmedi_action',
        { p_request: durableRequest, p_fingerprint: fingerprint }
      );
      if (claimError?.code === 'P0001')
        return reject('Consent or identity changed before the action claim.');
      if (claimError || !claim)
        throw new Error(
          'Durable action claim unavailable: ' +
            (claimError?.message ?? 'empty response')
        );
      executionId = claim.id;
      if (claim.state === 'conflict')
        return reject('Idempotency key is bound to another request.');
      if (claim.state === 'replay') {
        await audit.recordAudit({
          accountId: input.contact.accountId,
          correlationId: input.correlationId,
          action: 'healthcare.action.replayed',
          metadata: {
            executionId,
            personId,
            actorId: personId,
            idempotencyKey: input.idempotencyKey,
            trace,
          },
        });
        return claim.result as ProductionActionResult;
      }
      if (claim.state !== 'claimed') {
        // Gate 5 persists its provider request in a separate, idempotent
        // database transaction. If that write committed but the final result
        // response or projection was lost, recover only from those durable
        // rows. A missing/incompatible request remains an ambiguous claim and
        // still fails closed below; no retry may repeat the provider write.
        if (options.operational?.workflow === 'gate5') {
          const { data: recovered, error: recoveryError } = await db.rpc(
            'reconcile_whatsmedi_gate5_action',
            { p_execution_id: executionId }
          );
          if (!recoveryError && recovered) {
            await audit.recordAudit({
              accountId: input.contact.accountId,
              correlationId: input.correlationId,
              action: 'healthcare.action.recovered',
              metadata: {
                executionId,
                personId,
                actorId: personId,
                idempotencyKey: input.idempotencyKey,
                trace,
              },
            });
            return recovered as ProductionActionResult;
          }
        }
        await audit.recordAudit({
          accountId: input.contact.accountId,
          correlationId: input.correlationId,
          action: 'healthcare.action.in_progress',
          metadata: {
            executionId,
            personId,
            actorId: personId,
            idempotencyKey: input.idempotencyKey,
            trace,
          },
        });
        return result(
          'requires_human',
          'Execution is already claimed; reconcile its outcome before any retry.'
        );
      }
      event('claim', { executionId });
      let outcome: ActionResult | undefined;
      const guardedProvider: AppointmentAdapter = {
        async create(request) {
          event('provider_request', {
            providerId: request.providerId,
            executionId,
          });
          let response: AppointmentRecord;
          try {
            response = await provider.create(request);
          } catch (error) {
            event('provider_result', {
              status: 'failed',
              executionId,
              message:
                error instanceof Error ? error.message : 'Provider failed',
            });
            throw error;
          }
          if (
            !response ||
            response.personId !== personId ||
            response.providerId !== input.providerId ||
            ![
              'pending',
              'confirmed',
              'accepted',
              'rejected',
              'failed',
            ].includes(response.status) ||
            !response.appointmentId
          )
            throw new Error(
              'Provider returned an invalid or unattributable outcome.'
            );
          event('provider_result', { ...response });
          return response;
        },
      };
      const unsupported = async (): Promise<never> => {
        throw new Error('Unsupported in appointment composition');
      };
      const handlers = createHealthcareActionHandlers(
        {
          providers: { search: unsupported },
          diagnostics: { search: unsupported },
          pharmacies: { search: unsupported },
        },
        {
          appointments: guardedProvider,
          diagnosticBookings: { create: unsupported },
        }
      );
      const actions = new ActionRegistry();
      actions.register({
        definition: new HealthcareActionCatalog().get('appointment.create')!,
        handler: handlers.appointmentCreate,
      });
      const orchestrator = new MedCareActionOrchestrator(
        router,
        new ActionExecutor(actions)
      );
      const agents = new InMemoryAgentRegistry();
      agents.register(selected.definition);
      const agent = new AgentRuntime(
        agents,
        new AgentCapabilityGate(),
        {
          async record(record) {
            event('agent_result', {
              status: record.status,
              agentId: record.metadata.agentId,
            });
          },
        },
        {
          async getContext() {
            return context;
          },
        },
        {
          async execute(agentContext) {
            event('agent', { agentId: agentContext.agent.id });
            event('policy', {
              permitted: true,
              capability: agentContext.request.requestedCapability,
            });
            event('action_executor', { actionId: input.actionId });
            const execution = await orchestrator.handle({
              ...routingRequest,
              action: {
                ...durableRequest,
                capability: 'appointment.create',
                consentGranted: true,
                executionId,
              },
            });
            outcome = execution.execution;
            const providerStatus = (
              outcome.data as AppointmentRecord | undefined
            )?.status;
            if (providerStatus === 'rejected' || providerStatus === 'failed')
              outcome = {
                ...outcome,
                status: providerStatus,
                audit: { ...outcome.audit, status: providerStatus },
              };
            return {
              agentId: agentContext.agent.id,
              status: outcome.status === 'completed' ? 'completed' : 'failed',
              message: outcome.message,
              correlationId: input.correlationId,
              startedAt: agentContext.startedAt,
              completedAt: new Date().toISOString(),
              actions: [
                {
                  capability: 'appointment.create',
                  status:
                    outcome.status === 'completed' ? 'completed' : 'failed',
                  referenceId: executionId!,
                  message: outcome.message,
                },
              ],
            };
          },
        }
      );
      const agentResult = await agent.execute({
        accountId: input.contact.accountId,
        personId: resolved.person.id,
        actorId: personId,
        actorType: 'patient',
        purpose: 'appointment_booking',
        agentId: selected.definition.id,
        requestedCapability: 'appointment.create',
        message: 'Create confirmed-by-user appointment request',
        correlationId: input.correlationId,
      });
      outcome ??= result(
        'failed',
        agentResult.message ?? 'Agent did not execute the action.'
      );
      event('result', { status: outcome.status });
      const { data: finished, error: finishError } = await db.rpc(
        options.operational?.finishRpc ?? 'finish_whatsmedi_action',
        {
          p_execution_id: executionId,
          p_result: next
            ? {
                ...outcome,
                next: { candidate: next, executionId, status: outcome.status },
              }
            : outcome,
          p_trace: trace,
        }
      );
      if (finishError || !finished)
        throw new Error(
          'Action result requires reconciliation: ' +
            (finishError?.message ?? 'empty response')
        );
      return finished as ProductionActionResult;
    },
  };
}
