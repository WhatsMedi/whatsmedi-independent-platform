import type { SupabaseClient } from '@supabase/supabase-js'
import { TenantAiService } from '../ai-gateway/tenant-service'
import type { AiGateway } from '../ai-gateway/gateway'
import type { AiProvider } from '../ai-gateway/types'

export interface ClinicalAiRequest {
  accountId: string
  personId: string
  message: string
  correlationId: string
  system?: string
}

export interface ClinicalAiContext {
  personId: string
  authorized: boolean
  context: Record<string, unknown>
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
    context: ClinicalAiContext
    gateway: AiGateway
    managedKeys: Partial<Record<AiProvider, string>>
  }): Promise<ClinicalAiResult> {
    const { request, context } = input

    if (!context.authorized) {
      return {
        status: 'denied',
        response: null,
        ai: null,
        correlationId: request.correlationId,
        reason: 'health_context_not_authorized',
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

    const contextualSystem =
      request.system ??
      [
        'You are the WhatsMedi healthcare information assistant.',
        'Answer only within the authorized healthcare context.',
        'Do not invent clinical facts.',
        'For emergencies, direct the person to appropriate emergency care.',
      ].join(' ')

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
