import { describe, expect, it } from "vitest";
import { healthInformationAgent } from "../agent-runtime/agents/health-information";
import { patientSupportAgent } from "../agent-runtime/agents/patient-support";
import {
  InMemoryMedCareAgentRegistry,
} from "./registry";
import { MedCareAgentFactory } from "./factory";

describe("MedCareGPT Agent Control Plane", () => {
  it("creates an agent in draft state by default", () => {
    const factory = new MedCareAgentFactory();

    const agent = factory.create({
      definition: healthInformationAgent,
      metadata: {
        domain: "general-health",
        purpose: "Provide authorized health information",
        owner: "WhatsMedi",
        version: "1.0.0",
      },
    });

    expect(agent.definition.id).toBe(healthInformationAgent.id);
    expect(agent.lifecycle).toBe("draft");
    expect(agent.definition.enabled).toBe(false);
  });

  it("can create an active agent", () => {
    const factory = new MedCareAgentFactory();

    const agent = factory.create({
      definition: patientSupportAgent,
      metadata: {
        domain: "patient-support",
        purpose: "Support authorized patient interactions",
        owner: "WhatsMedi",
        version: "1.0.0",
      },
      lifecycle: "active",
    });

    expect(agent.lifecycle).toBe("active");
    expect(agent.definition.enabled).toBe(true);
  });

  it("registers and resolves a managed agent", () => {
    const factory = new MedCareAgentFactory();
    const registry = new InMemoryMedCareAgentRegistry();

    const agent = factory.create({
      definition: healthInformationAgent,
      metadata: {
        domain: "general-health",
        purpose: "Provide authorized health information",
        owner: "WhatsMedi",
        version: "1.0.0",
      },
      lifecycle: "active",
    });

    registry.register(agent);

    expect(registry.get(agent.definition.id)).toEqual(agent);
    expect(registry.listActive()).toHaveLength(1);
  });

  it("rejects duplicate registration", () => {
    const factory = new MedCareAgentFactory();
    const registry = new InMemoryMedCareAgentRegistry();

    const agent = factory.create({
      definition: healthInformationAgent,
      metadata: {
        domain: "general-health",
        purpose: "Provide authorized health information",
        owner: "WhatsMedi",
        version: "1.0.0",
      },
    });

    registry.register(agent);

    expect(() => registry.register(agent)).toThrow(
      "Agent already registered",
    );
  });

  it("supports draft to active lifecycle transition", () => {
    const factory = new MedCareAgentFactory();
    const registry = new InMemoryMedCareAgentRegistry();

    const agent = factory.create({
      definition: healthInformationAgent,
      metadata: {
        domain: "general-health",
        purpose: "Provide authorized health information",
        owner: "WhatsMedi",
        version: "1.0.0",
      },
    });

    registry.register(agent);

    const active = registry.transition(agent.definition.id, "active");

    expect(active.lifecycle).toBe("active");
    expect(active.definition.enabled).toBe(true);
    expect(registry.listActive()).toHaveLength(1);
  });

  it("supports active to disabled transition", () => {
    const factory = new MedCareAgentFactory();
    const registry = new InMemoryMedCareAgentRegistry();

    const agent = factory.create({
      definition: healthInformationAgent,
      metadata: {
        domain: "general-health",
        purpose: "Provide authorized health information",
        owner: "WhatsMedi",
        version: "1.0.0",
      },
      lifecycle: "active",
    });

    registry.register(agent);

    const disabled = registry.transition(
      agent.definition.id,
      "disabled",
    );

    expect(disabled.lifecycle).toBe("disabled");
    expect(disabled.definition.enabled).toBe(false);
    expect(registry.listActive()).toHaveLength(0);
  });

  it("prevents invalid lifecycle transitions", () => {
    const factory = new MedCareAgentFactory();
    const registry = new InMemoryMedCareAgentRegistry();

    const agent = factory.create({
      definition: healthInformationAgent,
      metadata: {
        domain: "general-health",
        purpose: "Provide authorized health information",
        owner: "WhatsMedi",
        version: "1.0.0",
      },
    });

    registry.register(agent);

    expect(() =>
      registry.transition(agent.definition.id, "disabled"),
    ).toThrow("Invalid agent lifecycle transition");
  });

  it("supports archiving an active agent", () => {
    const factory = new MedCareAgentFactory();
    const registry = new InMemoryMedCareAgentRegistry();

    const agent = factory.create({
      definition: healthInformationAgent,
      metadata: {
        domain: "general-health",
        purpose: "Provide authorized health information",
        owner: "WhatsMedi",
        version: "1.0.0",
      },
      lifecycle: "active",
    });

    registry.register(agent);

    const archived = registry.transition(
      agent.definition.id,
      "archived",
    );

    expect(archived.lifecycle).toBe("archived");
    expect(archived.definition.enabled).toBe(false);
    expect(registry.listActive()).toHaveLength(0);
  });
});

