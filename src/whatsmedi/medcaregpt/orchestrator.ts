import type {
  AgentInvoker,
  AgentRoutingRequest,
  MedCareOrchestrationResult,
  MedCareOrchestrator,
} from "./routing-types";
import type { AgentRouter } from "./routing-types";

export class DefaultMedCareOrchestrator
  implements MedCareOrchestrator
{
  constructor(
    private readonly router: AgentRouter,
    private readonly invoker: AgentInvoker,
  ) {}

  async handle(
    request: AgentRoutingRequest,
  ): Promise<MedCareOrchestrationResult> {
    const routing = this.router.route(request);

    if (!routing.selectedAgent) {
      return {
        routing,
        invocation: null,
      };
    }

    const invocation = await this.invoker.invoke({
      agentId: routing.selectedAgent.definition.id,
      routing: request,
    });

    return {
      routing,
      invocation,
    };
  }
}
