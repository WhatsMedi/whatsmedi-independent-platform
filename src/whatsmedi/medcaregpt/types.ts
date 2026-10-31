import type { AgentDefinition, AgentId } from "../agent-runtime/types";

export type AgentLifecycleState =
  | "draft"
  | "active"
  | "disabled"
  | "archived";

export interface AgentMetadata {
  domain: string;
  purpose: string;
  owner: string;
  version: string;
  tags?: readonly string[];
}

export interface ManagedAgent {
  definition: AgentDefinition;
  metadata: AgentMetadata;
  lifecycle: AgentLifecycleState;
  createdAt: string;
  updatedAt: string;
}

export interface RegisterAgentInput {
  definition: AgentDefinition;
  metadata: AgentMetadata;
  lifecycle?: AgentLifecycleState;
}

export interface AgentFactory {
  create(input: RegisterAgentInput): ManagedAgent;
}

export interface MedCareAgentRegistry {
  register(agent: ManagedAgent): void;
  get(agentId: AgentId): ManagedAgent | null;
  list(): readonly ManagedAgent[];
  listActive(): readonly ManagedAgent[];
  transition(
    agentId: AgentId,
    nextState: AgentLifecycleState,
  ): ManagedAgent;
}
