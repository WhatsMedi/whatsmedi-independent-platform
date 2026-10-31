import { createHash } from 'node:crypto';
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization';
import {
  GovernedHealthcareCommandAdapter,
  type GovernedCommandResult,
  type GovernedHealthcareCommand,
  type TrustedWhatsAppCommandContext,
} from './governed-healthcare-command-adapter';

/**
 * This server-only bridge begins after the signed webhook and canonical sender
 * resolver. It is intentionally not connected to that route in this batch.
 * A raw phone number, contact, or browser-provided account id is never input.
 */
export type VerifiedWhatsAppInbound = Readonly<{
  origin: 'meta_webhook';
  verification: 'verified';
  messageId: string;
  correlationId: string;
  senderRef: string;
  commandVersion: string;
}>;

export type GovernedCommandCapability =
  | 'SEEKER_REQUEST_STATUS'
  | 'SEEKER_EPISODE_STATUS'
  | 'SEEKER_CANCEL_REQUEST'
  | 'SEEKER_FOLLOW_UP_DECISION'
  | 'SEEKER_REQUEST_SERVICE';

export type CommandPrincipal = Readonly<{
  id: string;
  senderRef: string;
  accountId: string;
  userId: string;
  tenantScope: string;
  purpose: 'governed_healthcare_commands';
  capabilities: readonly GovernedCommandCapability[];
  enrolmentApprovalRef: string;
  policyVersion: string;
  auditReference: string;
  expiresAt: Date;
  revokedAt: Date | null;
}>;

export type CommandReceipt = Readonly<{
  id: string;
  accountId: string;
  origin: 'meta_webhook';
  messageId: string;
  fingerprint: string;
  commandVersion: string;
  status: 'claimed' | 'completed' | 'denied' | 'unsupported' | 'failed';
  outcomeCode: string | null;
  auditCorrelationId: string;
}>;

export interface GovernedWhatsAppCommandLedger {
  /** Atomically insert-or-read a tenant-scoped receipt. No payload is stored. */
  claimReceipt(input: Omit<CommandReceipt, 'id' | 'status' | 'outcomeCode'>): Promise<
    | Readonly<{ kind: 'claimed'; receipt: CommandReceipt }>
    | Readonly<{ kind: 'replay'; receipt: CommandReceipt }>
    | Readonly<{ kind: 'conflict'; receipt: CommandReceipt }>
  >;
  findPrincipal(senderRef: string): Promise<CommandPrincipal | null>;
  completeReceipt(input: Readonly<{
    receiptId: string;
    principalId: string | null;
    status: Exclude<CommandReceipt['status'], 'claimed'>;
    outcomeCode: string;
    auditCorrelationId: string;
  }>): Promise<void>;
}

/** The only permitted way for a bridge to receive a branded actor. */
export interface CommandPrincipalAuthority {
  issue(input: Readonly<{
    userId: string;
    requestedAccountId: string;
    minimumRole: 'agent';
  }>): Promise<AccountAuthorization>;
}

export type GovernedWhatsAppBridgeResult = Readonly<{
  outcome: 'completed' | 'denied' | 'unsupported' | 'processing';
  delivery: 'NO_SEND';
  correlationId: string;
  reason: string | null;
  result?: GovernedCommandResult;
}>;

/**
 * Durable command-principal boundary. The injected ledger is backed by the
 * forward-only SQL migration in a future server integration. This class has no
 * Meta transport, no browser caller, and no authority-issuance shortcut.
 */
export class GovernedWhatsAppCommandBridge {
  constructor(
    private readonly ledger: GovernedWhatsAppCommandLedger,
    private readonly authority: CommandPrincipalAuthority,
    private readonly adapter: GovernedHealthcareCommandAdapter,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(
    inbound: VerifiedWhatsAppInbound,
    command: unknown,
  ): Promise<GovernedWhatsAppBridgeResult> {
    if (!this.validInbound(inbound)) return this.denied(inbound, 'unverified_inbound');
    const intent = commandIntent(command);
    if (!intent) return this.denied(inbound, 'unsupported_command');
    if (intent === 'PROVIDER_REFERRAL_STATUS' || intent === 'PROVIDER_SUBMIT_REFERRAL')
      return this.denied(inbound, 'provider_channel_unsupported');
    if (!isGovernedCommandCapability(intent)) return this.denied(inbound, 'unsupported_command');

    // Lookup is deliberately before receipt claim: account id is only learned
    // from a separately approved principal, never from inbound data.
    const principal = await this.ledger.findPrincipal(inbound.senderRef);
    if (!this.activePrincipal(principal, inbound)) return this.denied(inbound, 'principal_not_active');
    if (!principal.capabilities.includes(intent))
      return this.denied(inbound, 'capability_denied');

    const receipt = await this.ledger.claimReceipt({
      accountId: principal.accountId,
      origin: inbound.origin,
      messageId: inbound.messageId,
      fingerprint: fingerprint(inbound.commandVersion, command),
      commandVersion: inbound.commandVersion,
      auditCorrelationId: inbound.correlationId,
    });
    if (receipt.kind === 'conflict') return this.denied(inbound, 'replay_conflict');
    if (receipt.kind === 'replay') {
      return receipt.receipt.status === 'claimed'
        ? this.processing(inbound)
        : this.denied(inbound, receipt.receipt.outcomeCode ?? 'replay_recorded');
    }

    let result: GovernedWhatsAppBridgeResult;
    try {
      const actor = await this.authority.issue({
        userId: principal.userId,
        requestedAccountId: principal.accountId,
        minimumRole: 'agent',
      });
      if (!isAccountAuthorization(actor) || actor.userId !== principal.userId || actor.accountId !== principal.accountId) {
        result = this.denied(inbound, 'authority_unavailable');
      } else {
        const trusted: TrustedWhatsAppCommandContext = {
          envelope: { verification: 'verified', messageId: inbound.messageId, correlationId: inbound.correlationId },
          identity: { accountId: actor.accountId, userId: actor.userId },
          actor,
        };
        const governed = await this.adapter.execute(trusted, command as GovernedHealthcareCommand);
        result = {
          outcome: governed.outcome,
          delivery: 'NO_SEND',
          correlationId: inbound.correlationId,
          reason: governed.audit.reason,
          result: governed,
        };
      }
    } catch {
      result = this.denied(inbound, 'authority_or_execution_denied');
    }

    await this.ledger.completeReceipt({
      receiptId: receipt.receipt.id,
      principalId: principal.id,
      status: result.outcome === 'completed' ? 'completed' : result.outcome === 'unsupported' ? 'unsupported' : 'denied',
      outcomeCode: result.reason ?? result.outcome,
      auditCorrelationId: inbound.correlationId,
    });
    return result;
  }

  private validInbound(value: VerifiedWhatsAppInbound): boolean {
    return value?.origin === 'meta_webhook'
      && value.verification === 'verified'
      && nonEmpty(value.messageId)
      && nonEmpty(value.correlationId)
      && nonEmpty(value.senderRef)
      && nonEmpty(value.commandVersion);
  }

  private activePrincipal(principal: CommandPrincipal | null, inbound: VerifiedWhatsAppInbound): principal is CommandPrincipal {
    return principal !== null
      && principal.senderRef === inbound.senderRef
      && principal.purpose === 'governed_healthcare_commands'
      && principal.revokedAt === null
      && principal.expiresAt.getTime() > this.now().getTime()
      && principal.policyVersion === inbound.commandVersion
      && nonEmpty(principal.enrolmentApprovalRef)
      && nonEmpty(principal.auditReference)
      && nonEmpty(principal.tenantScope);
  }

  private denied(inbound: Partial<VerifiedWhatsAppInbound>, reason: string): GovernedWhatsAppBridgeResult {
    return { outcome: 'denied', delivery: 'NO_SEND', correlationId: inbound?.correlationId ?? 'unavailable', reason };
  }

  private processing(inbound: VerifiedWhatsAppInbound): GovernedWhatsAppBridgeResult {
    return { outcome: 'processing', delivery: 'NO_SEND', correlationId: inbound.correlationId, reason: 'receipt_in_progress' };
  }
}

function commandIntent(command: unknown): string | null {
  if (!command || typeof command !== 'object' || !('intent' in command)) return null;
  const value = (command as { intent?: unknown }).intent;
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function isGovernedCommandCapability(value: string): value is GovernedCommandCapability {
  return value === 'SEEKER_REQUEST_STATUS'
    || value === 'SEEKER_EPISODE_STATUS'
    || value === 'SEEKER_CANCEL_REQUEST'
    || value === 'SEEKER_FOLLOW_UP_DECISION'
    || value === 'SEEKER_REQUEST_SERVICE';
}

function fingerprint(version: string, command: unknown): string {
  return createHash('sha256').update(`${version}:${stableJson(command)}`).digest('hex');
}

function stableJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  return `{${Object.keys(value as Record<string, unknown>).sort().map((key) => `${JSON.stringify(key)}:${stableJson((value as Record<string, unknown>)[key])}`).join(',')}}`;
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}
