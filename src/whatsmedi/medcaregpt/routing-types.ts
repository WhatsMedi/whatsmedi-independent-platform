import type { AgentId } from "../agent-runtime/types";
import type { ManagedAgent } from "./types";

export interface AgentRoutingRequest {
  intent: string;
  domain?: string;
  purpose?: string;
  requiredCapability?: string;
}

export interface AgentCandidate {
  agent: ManagedAgent;
  score: number;
  reasons: readonly string[];
}

export interface AgentRoutingDecision {
  selectedAgent: ManagedAgent | null;
  candidates: readonly AgentCandidate[];
  reason: string;
}

export interface AgentRouter {
  route(request: AgentRoutingRequest): AgentRoutingDecision;
}

export interface AgentInvocationRequest {
  agentId: AgentId;
  routing: AgentRoutingRequest;
}

export interface AgentInvocationResult {
  agentId: AgentId;
  status: "completed" | "failed";
  message: string;
  data?: unknown;
}

export interface AgentInvoker {
  invoke(request: AgentInvocationRequest): Promise<AgentInvocationResult>;
}

export interface MedCareOrchestrationResult {
  routing: AgentRoutingDecision;
  invocation: AgentInvocationResult | null;
}

export interface MedCareOrchestrator {
  handle(
    request: AgentRoutingRequest,
  ): Promise<MedCareOrchestrationResult>;
}


