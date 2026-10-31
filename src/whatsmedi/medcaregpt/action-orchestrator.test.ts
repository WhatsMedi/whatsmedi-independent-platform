import { describe, expect, it } from 'vitest';
import {
  ActionExecutor,
  ActionRegistry,
  type ActionHandler,
} from './action-execution';
import { MedCareActionOrchestrator } from './action-orchestrator';
import type { AgentRouter, AgentRoutingDecision } from './routing-types';
import type { ManagedAgent } from './types';

const actionHandler: ActionHandler = {
  async execute() {
    return {
      message: 'Appointment created.',
      data: {
        appointmentId: 'APT-001',
      },
    };
  },
};

const actionRequest = {
  actionId: 'appointment.create',
  capability: 'appointment.create',
  accountId: 'ACC-001',
  personId: 'PER-001',
  correlationId: 'COR-001',
  idempotencyKey: 'IDEM-001',
  input: {
    providerId: 'PROV-001',
  },
  consentGranted: true,
  userConfirmed: true,
};

function executor() {
  const registry = new ActionRegistry();

  registry.register({
    definition: {
      actionId: 'appointment.create',
      capability: 'appointment.create',
      risk: 'moderate',
      requiresConsent: true,
      requiresConfirmation: true,
      humanReviewRequired: false,
    },
    handler: actionHandler,
  });

  return new ActionExecutor(registry, () => '2026-09-22T15:30:00.000Z');
}

function router(selectedAgent: ManagedAgent | null): AgentRouter {
  return {
    route(): AgentRoutingDecision {
      return {
        selectedAgent,
        candidates: [],
        reason: selectedAgent
          ? 'authorized agent selected'
          : 'no authorized agent',
      };
    },
  };
}

const fakeAgent = {
  id: 'appointment-agent',
  lifecycle: 'active',
  definition: {
    capabilities: ['appointment.create'],
    allowedPurposes: [],
    enabled: true,
  },
} as unknown as ManagedAgent;

describe('MedCareGPT Routing → Action → Audit', () => {
  it.each([
    { lifecycle: 'disabled' },
    { definition: { ...fakeAgent.definition, enabled: false } },
    { definition: { ...fakeAgent.definition, capabilities: [] } },
  ])(
    'rejects unauthorized router selections before execution: %j',
    async (override) => {
      const service = new MedCareActionOrchestrator(
        router({ ...fakeAgent, ...override } as ManagedAgent),
        executor()
      );
      const result = await service.handle({
        intent: 'appointment',
        action: actionRequest,
      });
      expect(result.execution.status).toBe('rejected');
      expect(result.execution.data).toBeUndefined();
    }
  );

  it('rejects routing/action capability mismatch and unauthorized purposes', async () => {
    const service = new MedCareActionOrchestrator(
      router(fakeAgent),
      executor()
    );
    expect(
      (
        await service.handle({
          intent: 'appointment',
          requiredCapability: 'provider.search',
          action: actionRequest,
        })
      ).execution.status
    ).toBe('rejected');
    expect(
      (
        await service.handle({
          intent: 'appointment',
          purpose: 'medication_action',
          action: actionRequest,
        })
      ).execution.status
    ).toBe('rejected');
  });

  it('executes an action after successful routing', async () => {
    const service = new MedCareActionOrchestrator(
      router(fakeAgent),
      executor(),
      () => '2026-09-22T15:30:00.000Z'
    );

    const result = await service.handle({
      intent: 'create-appointment',
      domain: 'care-navigation',
      requiredCapability: 'appointment.create',
      action: actionRequest,
    });

    expect(result.routing.selectedAgent).not.toBeNull();
    expect(result.execution.status).toBe('completed');
    expect(result.execution.data).toEqual({
      appointmentId: 'APT-001',
    });
  });

  it('blocks action execution when routing fails', async () => {
    const service = new MedCareActionOrchestrator(
      router(null),
      executor(),
      () => '2026-09-22T15:30:00.000Z'
    );

    const result = await service.handle({
      intent: 'create-appointment',
      domain: 'care-navigation',
      requiredCapability: 'appointment.create',
      action: {
        ...actionRequest,
        idempotencyKey: 'IDEM-NO-AGENT',
      },
    });

    expect(result.routing.selectedAgent).toBeNull();
    expect(result.execution.status).toBe('rejected');
    expect(result.execution.message).toContain('No authorized');
  });

  it('preserves the action audit trail end-to-end', async () => {
    const service = new MedCareActionOrchestrator(
      router(fakeAgent),
      executor(),
      () => '2026-09-22T15:30:00.000Z'
    );

    const result = await service.handle({
      intent: 'create-appointment',
      domain: 'care-navigation',
      requiredCapability: 'appointment.create',
      action: actionRequest,
    });

    expect(result.execution.audit.accountId).toBe('ACC-001');
    expect(result.execution.audit.personId).toBe('PER-001');
    expect(result.execution.audit.correlationId).toBe('COR-001');
    expect(result.execution.audit.idempotencyKey).toBe('IDEM-001');
    expect(result.execution.audit.timestamp).toBe('2026-09-22T15:30:00.000Z');
  });
});
