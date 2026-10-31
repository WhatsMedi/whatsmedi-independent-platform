import type { AgentCandidate,
  AgentRouter,
  AgentRoutingDecision,
  AgentRoutingRequest,
} from "./routing-types";
import type { MedCareAgentRegistry } from "./types";

export class DeterministicAgentRouter implements AgentRouter {
  constructor(
    private readonly registry: MedCareAgentRegistry,
  ) {}

  route(request: AgentRoutingRequest): AgentRoutingDecision {
    const activeAgents = this.registry.listActive();

    const candidates: AgentCandidate[] = activeAgents
      .map((agent) => {
        let score = 0;
        const reasons: string[] = [];

        const normalizedIntent = request.intent.toLowerCase();
        const normalizedDescription =
          agent.definition.description.toLowerCase();
        const normalizedName = agent.definition.name.toLowerCase();

        if (
          normalizedDescription.includes(normalizedIntent) ||
          normalizedName.includes(normalizedIntent)
        ) {
          score += 10;
          reasons.push("intent matched agent name or description");
        }

        if (request.domain === agent.metadata.domain) {
          score += 20;
          reasons.push("domain matched");
        }

        if (
          request.purpose &&
          agent.definition.allowedPurposes.some((allowedPurpose) => allowedPurpose === request.purpose)
        ) {
          score += 20;
          reasons.push("purpose authorized by agent");
        }

        if (
          request.requiredCapability &&
          agent.definition.capabilities.some(
            (capability) => capability === request.requiredCapability,
          )
        ) {
          score += 30;
          reasons.push("required capability available");
        }

        return {
          agent,
          score,
          reasons,
        };
      })
      .filter((candidate) => candidate.score > 0)
      .sort(
        (a, b) =>
          b.score - a.score ||
          a.agent.definition.id.localeCompare(
            b.agent.definition.id,
          ),
      );

    const selectedAgent = candidates[0]?.agent ?? null;

    if (!selectedAgent) {
      return {
        selectedAgent: null,
        candidates,
        reason: "No active agent matched the routing request",
      };
    }

    return {
      selectedAgent,
      candidates,
      reason: "Selected highest-scoring active agent",
    };
  }
}









