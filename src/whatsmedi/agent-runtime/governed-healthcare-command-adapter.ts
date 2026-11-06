import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization';
import {
  resolveProviderWorkflow,
  type WorkflowResolveInput,
} from '../carenetwork/provider-workflow-packs';
import { ProviderWorkflowExecutionAdapter } from '../carenetwork/provider-workflow-execution';
import { SeekerProviderJourney } from '../carenetwork/seeker-provider-journey';
import { CareEpisodeJourney } from '../carenetwork/care-episode-journey';
import {
  ClosedLoopRecovery,
  type FollowUpDecision,
} from '../carenetwork/closed-loop-recovery';

/**
 * This is the post-verification boundary, not a replacement for the signed
 * Meta webhook. The webhook/identity layer must create this context only after
 * signature verification and canonical server-side identity resolution.
 * Phone numbers, client role claims, and client account IDs are intentionally
 * absent from this contract.
 */
export type TrustedWhatsAppCommandContext = Readonly<{
  envelope: Readonly<{
    verification: 'verified';
    messageId: string;
    correlationId: string;
  }>;
  identity: Readonly<{ accountId: string; userId: string }>;
  actor: AccountAuthorization;
}>;

type SeekerRequestInput = Parameters<ProviderWorkflowExecutionAdapter['submitSeeker']>[1];

/**
 * The provider implementation delegates to the existing inbox/decision
 * service. It receives a freshly server-issued actor and never a provider id
 * selected by the inbound message.
 */
export type ProviderWhatsAppRequestSummary = Readonly<{
  requestId: string;
  state: string;
  version: number;
}>;

export type ProviderWhatsAppDecision = Readonly<{
  requestId: string;
  state: 'accepted' | 'rejected';
  version: number;
}>;

export interface ProviderWhatsAppActionPort {
  viewRequests(actor: AccountAuthorization): Promise<readonly ProviderWhatsAppRequestSummary[]>;
  decideRequest(
    actor: AccountAuthorization,
    input: Readonly<{
      requestId: string;
      state: 'accepted' | 'rejected';
      version: number;
      evidence: string;
      idempotencyKey: string;
    }>,
  ): Promise<ProviderWhatsAppDecision>;
}

/** Only server-resolved, policy-complete command intents reach this adapter. */
export type GovernedHealthcareCommand =
  | Readonly<{ intent: 'SEEKER_REQUEST_STATUS'; requestId: string }>
  | Readonly<{ intent: 'SEEKER_EPISODE_STATUS'; episodeId: string }>
  | Readonly<{ intent: 'SEEKER_CANCEL_REQUEST'; requestId: string; version: number; policy: WorkflowResolveInput }>
  | Readonly<{ intent: 'SEEKER_FOLLOW_UP_DECISION'; opportunityId: string; decision: Extract<FollowUpDecision, 'ACCEPTED' | 'DECLINED'>; policy: WorkflowResolveInput }>
  | Readonly<{ intent: 'SEEKER_REQUEST_SERVICE'; confirmed: true; policy: WorkflowResolveInput; request: SeekerRequestInput }>
  | Readonly<{ intent: 'PROVIDER_VIEW_REQUESTS' }>
  | Readonly<{ intent: 'PROVIDER_ACCEPT_REQUEST'; requestId: string; version: number; evidence: string; idempotencyKey: string }>
  | Readonly<{ intent: 'PROVIDER_REJECT_REQUEST'; requestId: string; version: number; evidence: string; idempotencyKey: string }>
  // J2 currently permits provider referrals only from provider_workspace.
  // They remain deliberately unavailable to this WhatsApp ingress boundary.
  | Readonly<{ intent: 'PROVIDER_REFERRAL_STATUS' }>
  | Readonly<{ intent: 'PROVIDER_SUBMIT_REFERRAL' }>;

export type CommandResponseProposal = Readonly<{
  delivery: 'NO_SEND';
  kind: 'request_status' | 'episode_status' | 'request_submitted' | 'request_cancelled' | 'follow_up_decision' | 'provider_requests' | 'provider_decision' | 'referral_status' | 'referral_submitted' | 'denied' | 'unsupported';
  correlationId: string;
  data?: Readonly<Record<string, string | number>>;
}>;

export type GovernedCommandResult = Readonly<{
  outcome: 'completed' | 'denied' | 'unsupported';
  proposal: CommandResponseProposal;
  audit: Readonly<{
    messageId: string;
    correlationId: string;
    actorAccountId: string | null;
    intent: string;
    outcome: 'completed' | 'denied' | 'unsupported';
    reason: string | null;
  }>;
}>;

/**
 * Offline-only command composition. It does not parse raw messages, verify an
 * envelope, resolve an identity, persist an audit record, or deliver a reply.
 * Those responsibilities stay at their existing production boundaries.
 */
export class GovernedHealthcareCommandAdapter {
  private readonly completed = new Map<string, Readonly<{
    fingerprint: string;
    result: Promise<GovernedCommandResult>;
  }>>();

  constructor(
    private readonly workflows: ProviderWorkflowExecutionAdapter,
    private readonly seekerProvider: SeekerProviderJourney,
    private readonly episodes: CareEpisodeJourney,
    private readonly recovery: ClosedLoopRecovery,
    private readonly providerActions?: ProviderWhatsAppActionPort,
  ) {}

  async execute(
    context: TrustedWhatsAppCommandContext,
    command: GovernedHealthcareCommand,
  ): Promise<GovernedCommandResult> {
    const actor = this.trustedActor(context);
    if (!actor) return this.result(context, command.intent, 'denied', 'untrusted_context', null);

    const replayKey = `${actor.accountId}:${context.envelope.messageId}`;
    const fingerprint = JSON.stringify(command);
    const replay = this.completed.get(replayKey);
    if (replay) {
      if (replay.fingerprint !== fingerprint)
        return this.result(context, command.intent, 'denied', 'replay_conflict', actor);
      return replay.result;
    }
    const execution = this.executeOnce(context, actor, command).catch(() =>
      this.result(context, command.intent, 'denied', 'operation_denied', actor),
    );
    this.completed.set(replayKey, { fingerprint, result: execution });
    return execution;
  }

  private async executeOnce(
    context: TrustedWhatsAppCommandContext,
    actor: AccountAuthorization,
    command: GovernedHealthcareCommand,
  ): Promise<GovernedCommandResult> {
    switch (command.intent) {
      case 'SEEKER_REQUEST_STATUS': {
        const status = this.seekerProvider.getSeekerStatus(actor, command.requestId);
        return this.result(context, command.intent, 'completed', null, actor, 'request_status', status);
      }
      case 'SEEKER_EPISODE_STATUS': {
        const view = await this.episodes.seekerView(actor, command.episodeId);
        return this.result(context, command.intent, 'completed', null, actor, 'episode_status', {
          episodeId: view.episodeId, status: view.status, version: view.version,
        });
      }
      case 'SEEKER_CANCEL_REQUEST': {
        if (!this.permitted(command.policy, actor, 'STATUS_READ', 'SEEKER'))
          return this.result(context, command.intent, 'denied', 'policy_denied', actor);
        const cancelled = await this.recovery.cancelSeeker(actor, {
          id: command.requestId,
          version: command.version,
        });
        return this.result(context, command.intent, 'completed', null, actor, 'request_cancelled', cancelled.request);
      }
      case 'SEEKER_FOLLOW_UP_DECISION': {
        if (!this.permitted(command.policy, actor, 'EPISODE_FOLLOW_UP', 'SEEKER'))
          return this.result(context, command.intent, 'denied', 'policy_denied', actor);
        const opportunity = await this.recovery.decideFollowUp(actor, command);
        return this.result(context, command.intent, 'completed', null, actor, 'follow_up_decision', {
          episodeId: opportunity.episodeId, decision: opportunity.decision,
        });
      }
      case 'SEEKER_REQUEST_SERVICE': {
        if (command.confirmed !== true || !this.permitted(command.policy, actor, 'SEEKER_REQUEST', 'SEEKER'))
          return this.result(context, command.intent, 'denied', 'policy_denied', actor);
        const execution = await this.workflows.submitSeeker(command.policy, command.request);
        if (!execution.executed)
          return this.result(context, command.intent, 'denied', 'policy_denied', actor);
        return this.result(context, command.intent, 'completed', null, actor, 'request_submitted', execution.request);
      }
      case 'PROVIDER_VIEW_REQUESTS': {
        if (!this.providerActions)
          return this.result(context, command.intent, 'denied', 'provider_channel_unsupported', actor);
        const requests = await this.providerActions.viewRequests(actor);
        return this.result(context, command.intent, 'completed', null, actor, 'provider_requests', {
          requestCount: requests.length,
        });
      }
      case 'PROVIDER_ACCEPT_REQUEST':
      case 'PROVIDER_REJECT_REQUEST': {
        if (!this.providerActions)
          return this.result(context, command.intent, 'denied', 'provider_channel_unsupported', actor);
        if (!validProviderDecision(command))
          return this.result(context, command.intent, 'denied', 'invalid_provider_decision', actor);
        const state = command.intent === 'PROVIDER_ACCEPT_REQUEST' ? 'accepted' : 'rejected';
        const decision = await this.providerActions.decideRequest(actor, {
          requestId: command.requestId,
          version: command.version,
          evidence: command.evidence,
          idempotencyKey: command.idempotencyKey,
          state,
        });
        return this.result(context, command.intent, 'completed', null, actor, 'provider_decision', decision);
      }
      case 'PROVIDER_REFERRAL_STATUS':
      case 'PROVIDER_SUBMIT_REFERRAL':
        return this.result(context, command.intent, 'denied', 'provider_channel_unsupported', actor);
      default:
        return this.result(context, (command as { intent: string }).intent, 'unsupported', 'unsupported_command', actor);
    }
  }

  private trustedActor(context: TrustedWhatsAppCommandContext): AccountAuthorization | null {
    if (!isAccountAuthorization(context?.actor)) return null;
    if (context.envelope?.verification !== 'verified') return null;
    if (!nonEmpty(context.envelope.messageId) || !nonEmpty(context.envelope.correlationId)) return null;
    if (context.identity?.accountId !== context.actor.accountId || context.identity?.userId !== context.actor.userId)
      return null;
    return context.actor;
  }

  private permitted(
    policy: WorkflowResolveInput,
    actor: AccountAuthorization,
    action: WorkflowResolveInput['action'],
    role: WorkflowResolveInput['requesterRole'],
  ) {
    if (policy.actor !== actor || policy.requesterAccountId !== actor.accountId || policy.action !== action || policy.requesterRole !== role)
      return false;
    return resolveProviderWorkflow(policy).permitted;
  }

  private result(
    context: TrustedWhatsAppCommandContext,
    intent: string,
    outcome: GovernedCommandResult['outcome'],
    reason: string | null,
    actor: AccountAuthorization | null,
    kind: CommandResponseProposal['kind'] = outcome === 'unsupported' ? 'unsupported' : outcome === 'denied' ? 'denied' : 'request_status',
    data?: Record<string, string | number>,
  ): GovernedCommandResult {
    const correlationId = nonEmpty(context?.envelope?.correlationId) ? context.envelope.correlationId : 'unavailable';
    return {
      outcome,
      proposal: { delivery: 'NO_SEND', kind, correlationId, ...(data ? { data } : {}) },
      audit: { messageId: context?.envelope?.messageId ?? 'unavailable', correlationId, actorAccountId: actor?.accountId ?? null, intent, outcome, reason },
    };
  }
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function validProviderDecision(value: Readonly<{
  requestId: string;
  version: number;
  evidence: string;
  idempotencyKey: string;
}>) {
  return nonEmpty(value.requestId)
    && Number.isInteger(value.version)
    && value.version > 0
    && nonEmpty(value.evidence)
    && nonEmpty(value.idempotencyKey)
    && value.idempotencyKey.length <= 200;
}
