import type { SupabaseClient } from '@supabase/supabase-js'
import { TenantAiService } from '../ai-gateway/tenant-service'
import type { AiGateway } from '../ai-gateway/gateway'
import { isTrustedHealthContext } from '../health-context/service'
import type { HealthContext } from '../health-context/types'
import { healthAssistantSystemIdentity } from './assistant-identity'

export interface ClinicalAiRequest {
  accountId: string
  personId: string
  message: string
  correlationId: string
  system?: string
}

export interface ClinicalAiResult {
  status: 'completed' | 'denied' | 'failed'
  response: string | null
  ai: Awaited<ReturnType<TenantAiService['execute']>> | null
  correlationId: string
  reason?: string
}

export class ClinicalAiOrchestrator {
  private readonly tenantAi: TenantAiService

  constructor(
    db: SupabaseClient,
    tenantAi?: TenantAiService,
  ) {
    this.tenantAi = tenantAi ?? new TenantAiService(db)
  }

  async execute(input: {
    request: ClinicalAiRequest
    /** Must originate from HealthContextService after membership/consent checks. */
    context: HealthContext
    gateway: AiGateway
    managedKeys: Partial<Record<'openai' | 'google', string>>
  }): Promise<ClinicalAiResult> {
    const { request, context } = input

    if (!isTrustedHealthContext(context)) {
      return {
        status: 'denied',
        response: null,
        ai: null,
        correlationId: request.correlationId,
        reason: 'health_context_not_authorized',
      }
    }

    if (context.accountId !== request.accountId) {
      return {
        status: 'denied',
        response: null,
        ai: null,
        correlationId: request.correlationId,
        reason: 'health_context_account_mismatch',
      }
    }

    if (context.personId !== request.personId) {
      return {
        status: 'denied',
        response: null,
        ai: null,
        correlationId: request.correlationId,
        reason: 'health_context_person_mismatch',
      }
    }

    if (context.purpose !== 'clinical_conversation') {
      return {
        status: 'denied',
        response: null,
        ai: null,
        correlationId: request.correlationId,
        reason: 'health_context_purpose_mismatch',
      }
    }

    // Capability-specific instructions can narrow the assistant's work, but
    // cannot replace the canonical identity or deterministic authority
    // boundary. In particular, a legacy capability prompt must never turn
    // MedCareGPT into the user-facing assistant identity.
    const contextualSystem = [
      healthAssistantSystemIdentity(),
      `The active authorized role is ${context.activeActor.type}; do not change the role or person context.`,
      request.system?.trim(),
      'Answer only within the authorized healthcare context.',
      'For emergencies, direct the person to appropriate emergency care.',
    ]
      .filter((instruction): instruction is string => Boolean(instruction))
      .join(' ')

    try {
      const result = await this.tenantAi.execute({
        accountId: request.accountId,
        message: request.message,
        system: contextualSystem,
        correlationId: request.correlationId,
        gateway: input.gateway,
        managedKeys: input.managedKeys,
      })

      return {
        status: 'completed',
        response: result.text,
        ai: result,
        correlationId: request.correlationId,
      }
    } catch {
      return {
        status: 'failed',
        response: null,
        ai: null,
        correlationId: request.correlationId,
        reason: 'tenant_ai_execution_failed',
      }
    }
  }
}
