import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountAuthorization } from '../operations/account-authorization';
import { OperationalError } from '../operations/service';
import { providerDecision, providerInbox } from '../carenetwork/service';
import { publishGate5ProviderDecisionToSeeker } from '../carenetwork/seeker-return-supabase';
import type {
  ProviderWhatsAppActionPort,
  ProviderWhatsAppDecision,
  ProviderWhatsAppRequestSummary,
} from '../agent-runtime/governed-healthcare-command-adapter';
import { isProviderType, type ProviderType } from './provider-type-registry';
import { resolveProviderExperience } from './service';
import {
  authorizeProviderWhatsAppRelease,
  type ProviderWhatsAppOperation,
  type ProviderWhatsAppReleaseControl,
} from './whatsapp-release-controls';

/**
 * Server-only adapter from a governed WhatsApp command to the existing Gate 5
 * provider inbox/decision services. The inbound command has no provider id;
 * the provider identity and type are resolved again from the trusted actor.
 */
export class ProviderWhatsAppRequestOperations implements ProviderWhatsAppActionPort {
  constructor(
    private readonly db: SupabaseClient,
    private readonly release: Readonly<{
      geography: string;
      whatsappChannelAvailable: boolean;
      controls: readonly ProviderWhatsAppReleaseControl[];
    }>,
  ) {}

  async viewRequests(actor: AccountAuthorization): Promise<readonly ProviderWhatsAppRequestSummary[]> {
    const context = await this.context(actor, 'VIEW_REQUESTS');
    const rows = await providerInbox(this.db, actor, context.providerId);
    return rows.map((row) => ({
      requestId: row.requestId,
      state: row.state,
      version: row.version,
    }));
  }

  async decideRequest(
    actor: AccountAuthorization,
    input: Readonly<{
      requestId: string;
      state: 'accepted' | 'rejected';
      version: number;
      evidence: string;
      idempotencyKey: string;
    }>,
  ): Promise<ProviderWhatsAppDecision> {
    await this.context(actor, input.state === 'accepted' ? 'ACCEPT_REQUEST' : 'REJECT_REQUEST');
    const result = await providerDecision(this.db, actor, {
      requestId: input.requestId,
      state: input.state,
      version: input.version,
      evidence: input.evidence,
      key: input.idempotencyKey,
    }) as { requestId?: unknown; state?: unknown; version?: unknown };
    const state = result.state === 'accepted' || result.state === 'rejected'
      ? result.state
      : input.state;
    const version = typeof result.version === 'number' ? result.version : input.version;
    const decision = {
      requestId: typeof result.requestId === 'string' ? result.requestId : input.requestId,
      state,
      version,
    };
    await publishGate5ProviderDecisionToSeeker(this.db, decision);
    return decision;
  }

  private async context(actor: AccountAuthorization, operation: ProviderWhatsAppOperation) {
    const context = await resolveProviderExperience(this.db, actor);
    if (!context.providerId || !isProviderType(context.providerType))
      throw new OperationalError('Verified provider identity required', '42501');
    this.assertRelease(context.providerType, operation);
    return { providerId: context.providerId, providerType: context.providerType };
  }

  private assertRelease(providerType: ProviderType, operation: ProviderWhatsAppOperation) {
    const decision = authorizeProviderWhatsAppRelease({
      providerType,
      geography: this.release.geography,
      operation,
      whatsappChannelAvailable: this.release.whatsappChannelAvailable,
      controls: this.release.controls,
    });
    if (!decision.permitted)
      throw new OperationalError(`WhatsApp provider operation unavailable: ${decision.reason}`, '42501');
  }
}
