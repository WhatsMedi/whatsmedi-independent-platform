import { describe, expect, it } from 'vitest';
import {
  ActionExecutor,
  ActionRegistry,
  type ActionHandler,
} from './action-execution';

const handler: ActionHandler = {
  async execute() {
    return {
      message: 'Appointment action executed.',
      data: { appointmentId: 'APT-001' },
    };
  },
};

function createExecutor() {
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
    handler,
  });

  return new ActionExecutor(registry, () => '2026-09-22T15:00:00.000Z');
}

const baseRequest = {
  actionId: 'appointment.create',
  capability: 'appointment.create',
  accountId: 'ACC-1',
  personId: 'PER-1',
  correlationId: 'COR-1',
  idempotencyKey: 'IDEM-1',
  input: { providerId: 'PROV-1' },
  consentGranted: true,
  userConfirmed: true,
};

describe('MedCareGPT Action Execution Layer', () => {
  it('isolates replay keys by account and rejects rebinding to another person or payload', async () => {
    const executor = createExecutor();
    await executor.execute(baseRequest);
    expect(
      (await executor.execute({ ...baseRequest, accountId: 'ACC-2' })).audit
        .accountId
    ).toBe('ACC-2');
    expect(
      (await executor.execute({ ...baseRequest, personId: 'PER-2' })).status
    ).toBe('rejected');
    expect(
      (
        await executor.execute({
          ...baseRequest,
          input: { providerId: 'OTHER' },
        })
      ).status
    ).toBe('rejected');
  });

  it('rechecks consent before replaying a completed result', async () => {
    const executor = createExecutor();
    await executor.execute(baseRequest);
    expect(
      (await executor.execute({ ...baseRequest, consentGranted: false })).status
    ).toBe('rejected');
    expect(
      (await executor.execute({ ...baseRequest, userConfirmed: false })).status
    ).toBe('requires_confirmation');
  });

  it('coalesces concurrent retries before the provider finishes', async () => {
    let calls = 0;
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    const registry = new ActionRegistry();
    registry.register({
      definition: {
        actionId: baseRequest.actionId,
        capability: baseRequest.capability,
        risk: 'low',
        requiresConsent: true,
        requiresConfirmation: true,
        humanReviewRequired: false,
      },
      handler: {
        async execute() {
          calls++;
          await barrier;
          return { message: 'done' };
        },
      },
    });
    const executor = new ActionExecutor(registry);
    const first = executor.execute(baseRequest);
    const retry = executor.execute(baseRequest);
    release();
    const results = await Promise.all([first, retry]);
    expect(calls).toBe(1);
    expect(results[0]).toEqual(results[1]);
  });

  it('executes an authorized action', async () => {
    const result = await createExecutor().execute(baseRequest);

    expect(result.status).toBe('completed');
    expect(result.data).toEqual({ appointmentId: 'APT-001' });
    expect(result.audit.risk).toBe('moderate');
  });

  it('rejects unknown actions', async () => {
    const executor = createExecutor();

    const result = await executor.execute({
      ...baseRequest,
      actionId: 'unknown.action',
      idempotencyKey: 'IDEM-2',
    });

    expect(result.status).toBe('rejected');
  });

  it('rejects capability mismatch', async () => {
    const result = await createExecutor().execute({
      ...baseRequest,
      capability: 'provider.search',
      idempotencyKey: 'IDEM-3',
    });

    expect(result.status).toBe('rejected');
  });

  it('requires consent', async () => {
    const result = await createExecutor().execute({
      ...baseRequest,
      consentGranted: false,
      idempotencyKey: 'IDEM-4',
    });

    expect(result.status).toBe('rejected');
    expect(result.message).toContain('consent');
  });

  it('requires explicit confirmation', async () => {
    const result = await createExecutor().execute({
      ...baseRequest,
      userConfirmed: false,
      idempotencyKey: 'IDEM-5',
    });

    expect(result.status).toBe('requires_confirmation');
  });

  it('supports idempotent execution', async () => {
    let executions = 0;

    const registry = new ActionRegistry();

    registry.register({
      definition: {
        actionId: 'test.action',
        capability: 'test.action',
        risk: 'low',
        requiresConsent: false,
        requiresConfirmation: false,
        humanReviewRequired: false,
      },
      handler: {
        async execute() {
          executions += 1;
          return { message: 'done' };
        },
      },
    });

    const executor = new ActionExecutor(
      registry,
      () => '2026-09-22T15:00:00.000Z'
    );

    const request = {
      ...baseRequest,
      actionId: 'test.action',
      capability: 'test.action',
      idempotencyKey: 'IDEM-SAME',
      consentGranted: false,
      userConfirmed: false,
    };

    const first = await executor.execute(request);
    const second = await executor.execute(request);

    expect(first.status).toBe('completed');
    expect(second.status).toBe('completed');
    expect(executions).toBe(1);
  });

  it('routes high-risk actions to human review', async () => {
    const registry = new ActionRegistry();

    registry.register({
      definition: {
        actionId: 'high.risk.action',
        capability: 'high.risk.action',
        risk: 'high',
        requiresConsent: true,
        requiresConfirmation: true,
        humanReviewRequired: true,
      },
      handler,
    });

    const result = await new ActionExecutor(registry).execute({
      ...baseRequest,
      actionId: 'high.risk.action',
      capability: 'high.risk.action',
      idempotencyKey: 'IDEM-HIGH',
    });

    expect(result.status).toBe('requires_human');
  });

  it('produces an auditable result', async () => {
    const result = await createExecutor().execute(baseRequest);

    expect(result.audit.actionId).toBe('appointment.create');
    expect(result.audit.accountId).toBe('ACC-1');
    expect(result.audit.personId).toBe('PER-1');
    expect(result.audit.correlationId).toBe('COR-1');
    expect(result.audit.idempotencyKey).toBe('IDEM-1');
    expect(result.audit.timestamp).toBe('2026-09-22T15:00:00.000Z');
  });

  it('prevents duplicate registrations', () => {
    const registry = new ActionRegistry();

    registry.register({
      definition: {
        actionId: 'duplicate.action',
        capability: 'duplicate.action',
        risk: 'low',
        requiresConsent: false,
        requiresConfirmation: false,
        humanReviewRequired: false,
      },
      handler,
    });

    expect(() =>
      registry.register({
        definition: {
          actionId: 'duplicate.action',
          capability: 'duplicate.action',
          risk: 'low',
          requiresConsent: false,
          requiresConfirmation: false,
          humanReviewRequired: false,
        },
        handler,
      })
    ).toThrow('Action already registered');
  });
});
