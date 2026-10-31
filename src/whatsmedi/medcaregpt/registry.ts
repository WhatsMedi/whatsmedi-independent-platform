import type { AgentId } from "../agent-runtime/types";
import type {
  AgentLifecycleState,
  ManagedAgent,
  MedCareAgentRegistry,
} from "./types";

const allowedTransitions: Record<
  AgentLifecycleState,
  readonly AgentLifecycleState[]
> = {
  draft: ["active", "archived"],
  active: ["disabled", "archived"],
  disabled: ["active", "archived"],
  archived: [],
};

export class InMemoryMedCareAgentRegistry implements MedCareAgentRegistry {
  private readonly agents = new Map<AgentId, ManagedAgent>();

  register(agent: ManagedAgent): void {
    if (this.agents.has(agent.definition.id)) {
      throw new Error(`Agent already registered: ${agent.definition.id}`);
    }

    this.agents.set(agent.definition.id, agent);
  }

  get(agentId: AgentId): ManagedAgent | null {
    return this.agents.get(agentId) ?? null;
  }

  list(): readonly ManagedAgent[] {
    return [...this.agents.values()];
  }

  listActive(): readonly ManagedAgent[] {
    return [...this.agents.values()].filter(
      (agent) => agent.lifecycle === "active" && agent.definition.enabled,
    );
  }

  transition(
    agentId: AgentId,
    nextState: AgentLifecycleState,
  ): ManagedAgent {
    const current = this.agents.get(agentId);

    if (!current) {
      throw new Error(`Unknown agent: ${agentId}`);
    }

    if (current.lifecycle === nextState) {
      return current;
    }

    if (!allowedTransitions[current.lifecycle].includes(nextState)) {
      throw new Error(
        `Invalid agent lifecycle transition: ${current.lifecycle} -> ${nextState}`,
      );
    }

    const now = new Date().toISOString();

    const updated: ManagedAgent = {
      ...current,
      lifecycle: nextState,
      definition: {
        ...current.definition,
        enabled: nextState === "active",
      },
      updatedAt: now,
    };

    this.agents.set(agentId, updated);

    return updated;
  }
}
