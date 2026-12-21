import type { SupabaseClient } from '@supabase/supabase-js';
import { AiGateway } from './gateway';
import type { AiRequest, AiResponse } from './types';
import { decryptAiSecret } from './security/secrets';
import { createUsageLedgerRecord } from './usage/ledger';
import { SupabaseAiConfigRepository } from './repository/config-repository';
import { SupabaseAiUsageRepository } from './repository/usage-repository';

export interface ExecuteTenantAiInput {
  approvedProvider?: string;
  accountId: string;
  message: string;
  system?: string;
  correlationId: string;
  gateway: AiGateway;
  managedKeys: Partial<Record<import('./types').AiProvider, string>>;
}

export class TenantAiService {
  private readonly configs: SupabaseAiConfigRepository;
  private readonly usage: SupabaseAiUsageRepository;

  constructor(private readonly db: SupabaseClient) {
    this.configs = new SupabaseAiConfigRepository(db);
    this.usage = new SupabaseAiUsageRepository(db);
  }

  async execute(input: ExecuteTenantAiInput): Promise<AiResponse> {
    const config = await this.configs.get(input.accountId);

    if (!config) {
      throw new Error(`AI configuration not found for account ${input.accountId}`);
    }

    if (input.approvedProvider !== undefined && input.approvedProvider !== config.provider)
      throw new Error('AI provider changed');
    if (!config.enabled) {
      throw new Error('AI is disabled for this account');
    }

    let apiKey: string | undefined;

    if (config.mode === 'managed') {
      apiKey = input.managedKeys[config.provider];
    } else {
      if (!config.encryptedApiKey) {
        throw new Error('BYO AI key is not configured');
      }

      apiKey = decryptAiSecret(config.encryptedApiKey);
    }

    if (!apiKey) {
      throw new Error(`No API key available for ${config.provider}`);
    }

    const request: AiRequest = {
      accountId: config.accountId,
      provider: config.provider,
      mode: config.mode,
      model: config.model,
      system: input.system,
      message: input.message,
      correlationId: input.correlationId,
    };

    try {
      const result = await input.gateway.generate(request, apiKey);

      const ledger = createUsageLedgerRecord({
        accountId: config.accountId,
        correlationId: input.correlationId,
        provider: config.provider,
        mode: config.mode,
        model: config.model,
        usage: result.usage,
        status: 'completed',
      });

      await this.usage.recordUsage(ledger);

      await this.usage.recordAudit({
        accountId: config.accountId,
        correlationId: input.correlationId,
        action: 'ai.execution.completed',
        provider: config.provider,
        mode: config.mode,
        model: config.model,
      });

      return result;
    } catch (error) {
      await this.usage.recordAudit({
        accountId: config.accountId,
        correlationId: input.correlationId,
        action: 'ai.execution.failed',
        provider: config.provider,
        mode: config.mode,
        model: config.model,
        metadata: {
          error: error instanceof Error ? error.message : 'Unknown AI error',
        },
      });

      throw error;
    }
  }
}
