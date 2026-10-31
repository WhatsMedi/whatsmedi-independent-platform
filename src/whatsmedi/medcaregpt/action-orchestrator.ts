import type {
  AgentRouter,
  AgentRoutingDecision,
  AgentRoutingRequest,
} from './routing-types';
import {
  ActionExecutor,
  type ActionRequest,
  type ActionResult,
} from './action-execution';

export interface MedCareActionRequest extends AgentRoutingRequest {
  action: ActionRequest;
}

export interface MedCareActionResult {
  routing: AgentRoutingDecision;
  execution: ActionResult;
}

export class MedCareActionOrchestrator {
  constructor(
    private readonly router: AgentRouter,
    private readonly executor: ActionExecutor,
    private readonly now: () => string = () => new Date().toISOString()
  ) {}

  async handle(request: MedCareActionRequest): Promise<MedCareActionResult> {
    const routing = this.router.route(request);
    const agent = routing.selectedAgent;

    if (
      !agent ||
      agent.lifecycle !== 'active' ||
      !agent.definition.enabled ||
      !agent.definition.capabilities.some(
        (capability) => capability === request.action.capability
      ) ||
      (request.requiredCapability !== undefined &&
        request.requiredCapability !== request.action.capability) ||
      (request.purpose !== undefined &&
        !agent.definition.allowedPurposes.some(
          (purpose) => purpose === request.purpose
        ))
    ) {
      return {
        routing,
        execution: {
          actionId: request.action.actionId,
          status: 'rejected',
          correlationId: request.action.correlationId,
          idempotencyKey: request.action.idempotencyKey,
          message:
            'No authorized MedCareGPT agent is available for this request.',
          audit: {
            actionId: request.action.actionId,
            capability: request.action.capability,
            accountId: request.action.accountId,
            personId: request.action.personId,
            correlationId: request.action.correlationId,
            idempotencyKey: request.action.idempotencyKey,
            risk: 'low',
            status: 'rejected',
            timestamp: this.now(),
          },
        },
      };
    }

    return {
      routing,
      execution: await this.executor.execute(request.action),
    };
  }
}
