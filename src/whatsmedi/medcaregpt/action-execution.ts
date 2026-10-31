export type ActionRisk = 'low' | 'moderate' | 'high' | 'critical';

export type ActionStatus =
  | 'completed'
  | 'rejected'
  | 'requires_confirmation'
  | 'requires_human'
  | 'failed';

export interface ActionRequest {
  actionId: string;
  capability: string;
  accountId: string;
  personId: string;
  correlationId: string;
  idempotencyKey: string;
  input: unknown;
  consentGranted: boolean;
  userConfirmed: boolean;
  /** Assigned only after a durable production execution claim. */
  executionId?: string;
}

export interface ActionContext {
  request: ActionRequest;
  risk: ActionRisk;
  timestamp: string;
}

export interface ActionDefinition {
  actionId: string;
  capability: string;
  risk: ActionRisk;
  requiresConsent: boolean;
  requiresConfirmation: boolean;
  humanReviewRequired: boolean;
}

export interface ActionResult {
  actionId: string;
  status: ActionStatus;
  correlationId: string;
  idempotencyKey: string;
  message: string;
  data?: unknown;
  audit: {
    actionId: string;
    capability: string;
    accountId: string;
    personId: string;
    correlationId: string;
    idempotencyKey: string;
    risk: ActionRisk;
    status: ActionStatus;
    timestamp: string;
  };
}

export interface ActionHandler {
  execute(context: ActionContext): Promise<{
    message: string;
    data?: unknown;
  }>;
}

export interface ActionRegistration {
  definition: ActionDefinition;
  handler: ActionHandler;
}

export class ActionRegistry {
  private readonly actions = new Map<string, ActionRegistration>();

  register(registration: ActionRegistration): void {
    if (this.actions.has(registration.definition.actionId)) {
      throw new Error(
        `Action already registered: ${registration.definition.actionId}`
      );
    }

    this.actions.set(registration.definition.actionId, registration);
  }

  get(actionId: string): ActionRegistration | undefined {
    return this.actions.get(actionId);
  }

  has(actionId: string): boolean {
    return this.actions.has(actionId);
  }
}

export class ActionExecutor {
  private readonly completed = new Map<
    string,
    { fingerprint: string; result: ActionResult }
  >();
  private readonly inFlight = new Map<
    string,
    { fingerprint: string; result: Promise<ActionResult> }
  >();

  constructor(
    private readonly registry: ActionRegistry,
    private readonly now: () => string = () => new Date().toISOString()
  ) {}

  async execute(request: ActionRequest): Promise<ActionResult> {
    const registration = this.registry.get(request.actionId);

    if (!registration) {
      return this.result(
        request,
        'rejected',
        `Action is not registered: ${request.actionId}`
      );
    }

    const { definition, handler } = registration;

    if (definition.capability !== request.capability) {
      return this.result(
        request,
        'rejected',
        'Requested capability is not authorized for this action.'
      );
    }

    if (definition.requiresConsent && !request.consentGranted) {
      return this.result(
        request,
        'rejected',
        'Required consent has not been granted.'
      );
    }

    if (definition.humanReviewRequired) {
      return this.result(
        request,
        'requires_human',
        'Human review is required before this action can execute.'
      );
    }

    if (definition.requiresConfirmation && !request.userConfirmed) {
      return this.result(
        request,
        'requires_confirmation',
        'Explicit user confirmation is required before execution.'
      );
    }

    // Revalidate policy before replay. Keys belong to an account, while the
    // fingerprint binds a key to its original person, action and payload.
    const key = JSON.stringify([request.accountId, request.idempotencyKey]);
    const fingerprint = JSON.stringify([
      request.personId,
      request.actionId,
      request.capability,
      request.input,
    ]);
    const previous = this.completed.get(key) ?? this.inFlight.get(key);
    if (previous) {
      if (previous.fingerprint !== fingerprint) {
        return this.result(
          request,
          'rejected',
          'Idempotency key is already bound to another request.'
        );
      }
      return previous.result;
    }

    const execution = this.executeHandler(request, definition, handler);
    this.inFlight.set(key, { fingerprint, result: execution });
    try {
      const result = await execution;
      if (result.status === 'completed') {
        this.completed.set(key, { fingerprint, result });
      }
      return result;
    } finally {
      this.inFlight.delete(key);
    }
  }

  private async executeHandler(
    request: ActionRequest,
    definition: ActionDefinition,
    handler: ActionHandler
  ): Promise<ActionResult> {
    try {
      const execution = await handler.execute({
        request,
        risk: definition.risk,
        timestamp: this.now(),
      });

      const result = this.result(
        request,
        'completed',
        execution.message,
        execution.data,
        definition.risk
      );

      return result;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Action execution failed.';

      return this.result(
        request,
        'failed',
        message,
        undefined,
        definition.risk
      );
    }
  }

  private result(
    request: ActionRequest,
    status: ActionStatus,
    message: string,
    data?: unknown,
    risk: ActionRisk = 'low'
  ): ActionResult {
    const timestamp = this.now();

    return {
      actionId: request.actionId,
      status,
      correlationId: request.correlationId,
      idempotencyKey: request.idempotencyKey,
      message,
      data,
      audit: {
        actionId: request.actionId,
        capability: request.capability,
        accountId: request.accountId,
        personId: request.personId,
        correlationId: request.correlationId,
        idempotencyKey: request.idempotencyKey,
        risk,
        status,
        timestamp,
      },
    };
  }
}
