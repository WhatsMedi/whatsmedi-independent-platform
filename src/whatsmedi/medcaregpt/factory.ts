import type { AgentDefinition } from "../agent-runtime/types";
import type {
  AgentFactory as AgentFactoryContract,
  ManagedAgent,
  RegisterAgentInput,
} from "./types";

function validateDefinition(definition: AgentDefinition): void {
  if (!definition.id) {
    throw new Error("Agent definition requires an id");
  }

  if (!definition.name) {
    throw new Error(`Agent ${definition.id} requires a name`);
  }

  if (!definition.description) {
    throw new Error(`Agent ${definition.id} requires a description`);
  }

  if (!Array.isArray(definition.capabilities)) {
    throw new Error(`Agent ${definition.id} requires capabilities`);
  }

  if (!Array.isArray(definition.allowedPurposes)) {
    throw new Error(`Agent ${definition.id} requires allowed purposes`);
  }
}

export class MedCareAgentFactory implements AgentFactoryContract {
  create(input: RegisterAgentInput): ManagedAgent {
    validateDefinition(input.definition);

    if (!input.metadata.domain.trim()) {
      throw new Error("Agent metadata requires a domain");
    }

    if (!input.metadata.purpose.trim()) {
      throw new Error("Agent metadata requires a purpose");
    }

    if (!input.metadata.owner.trim()) {
      throw new Error("Agent metadata requires an owner");
    }

    if (!input.metadata.version.trim()) {
      throw new Error("Agent metadata requires a version");
    }

    const now = new Date().toISOString();
    const lifecycle = input.lifecycle ?? "draft";

    return {
      definition: {
        ...input.definition,
        enabled: lifecycle === "active",
      },
      metadata: {
        ...input.metadata,
        tags: input.metadata.tags ? [...input.metadata.tags] : undefined,
      },
      lifecycle,
      createdAt: now,
      updatedAt: now,
    };
  }
}
