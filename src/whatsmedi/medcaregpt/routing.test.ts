import { describe, expect, it, vi } from "vitest";
import { healthInformationAgent } from "../agent-runtime/agents/health-information";
import { patientSupportAgent } from "../agent-runtime/agents/patient-support";
import {
  DefaultMedCareOrchestrator,
} from "./orchestrator";
import {
  DeterministicAgentRouter,
} from "./router";
import type { AgentInvoker } from "./routing-types";
import {
  InMemoryMedCareAgentRegistry,
} from "./registry";
import { MedCareAgentFactory } from "./factory";

function createRegistry() {
  const factory = new MedCareAgentFactory();
  const registry = new InMemoryMedCareAgentRegistry();

  registry.register(
    factory.create({
      definition: healthInformationAgent,
      metadata: {
        domain: "general-health",
        purpose: "Provide authorized health information",
        owner: "WhatsMedi",
        version: "1.0.0",
      },
      lifecycle: "active",
    }),
  );

  registry.register(
    factory.create({
      definition: patientSupportAgent,
      metadata: {
        domain: "patient-support",
        purpose: "Support authorized patient interactions",
        owner: "WhatsMedi",
        version: "1.0.0",
      },
      lifecycle: "active",
    }),
  );

  return registry;
}

describe("MedCareGPT Router", () => {
  it("routes to an active agent", () => {
    const registry = createRegistry();
    const router = new DeterministicAgentRouter(registry);

    const decision = router.route({
      intent: "health information",
      domain: "general-health",
      purpose: "Provide authorized health information",
    });

    expect(decision.selectedAgent).not.toBeNull();
    expect(decision.selectedAgent?.definition.id).toBe(
      healthInformationAgent.id,
    );
  });

  it("uses domain as a strong routing signal", () => {
    const registry = createRegistry();
    const router = new DeterministicAgentRouter(registry);

    const decision = router.route({
      intent: "patient",
      domain: "patient-support",
      purpose: "Support authorized patient interactions",
    });

    expect(decision.selectedAgent?.definition.id).toBe(
      patientSupportAgent.id,
    );
  });

  it("returns no agent when nothing matches", () => {
    const registry = createRegistry();
    const router = new DeterministicAgentRouter(registry);

    const decision = router.route({
      intent: "unknown-specialty",
      domain: "unknown-domain",
    });

    expect(decision.selectedAgent).toBeNull();
});

  it("never routes to a disabled agent", () => {
    const registry = createRegistry();

    const disabled = registry.get(patientSupportAgent.id);
    expect(disabled).not.toBeNull();

    registry.transition(patientSupportAgent.id, "disabled");

    const router = new DeterministicAgentRouter(registry);

    const decision = router.route({
      intent: "patient",
      domain: "patient-support",
    });

    expect(decision.selectedAgent).toBeNull();
  });
});

describe("MedCareGPT Orchestrator", () => {
  it("invokes the selected agent through the invocation boundary", async () => {
    const registry = createRegistry();
    const router = new DeterministicAgentRouter(registry);

    const invoker: AgentInvoker = {
      invoke: vi.fn().mockResolvedValue({
        agentId: healthInformationAgent.id,
        status: "completed",
        message: "Health information agent completed",
      }),
    };

    const orchestrator = new DefaultMedCareOrchestrator(
      router,
      invoker,
    );

    const result = await orchestrator.handle({
      intent: "health information",
      domain: "general-health",
      purpose: "Provide authorized health information",
    });

    expect(result.routing.selectedAgent?.definition.id).toBe(
      healthInformationAgent.id,
    );

    expect(result.invocation?.status).toBe("completed");

    expect(invoker.invoke).toHaveBeenCalledWith({
      agentId: healthInformationAgent.id,
      routing: {
        intent: "health information",
        domain: "general-health",
        purpose: "Provide authorized health information",
      },
    });
  });

  it("does not invoke when routing finds no agent", async () => {
    const registry = createRegistry();
    const router = new DeterministicAgentRouter(registry);

    const invoker: AgentInvoker = {
      invoke: vi.fn(),
    };

    const orchestrator = new DefaultMedCareOrchestrator(
      router,
      invoker,
    );

    const result = await orchestrator.handle({
      intent: "nonexistent",
      domain: "nonexistent",
    });

    expect(result.routing.selectedAgent).toBeNull();
    expect(result.invocation).toBeNull();
    expect(invoker.invoke).not.toHaveBeenCalled();
  });

  it("propagates invocation failure as a completed orchestration result", async () => {
    const registry = createRegistry();
    const router = new DeterministicAgentRouter(registry);

    const invoker: AgentInvoker = {
      invoke: vi.fn().mockResolvedValue({
        agentId: healthInformationAgent.id,
        status: "failed",
        message: "Agent execution failed",
      }),
    };

    const orchestrator = new DefaultMedCareOrchestrator(
      router,
      invoker,
    );

    const result = await orchestrator.handle({
      intent: "health information",
      domain: "general-health",
    });

    expect(result.invocation?.status).toBe("failed");
    expect(result.invocation?.message).toBe(
      "Agent execution failed",
    );
  });
});


