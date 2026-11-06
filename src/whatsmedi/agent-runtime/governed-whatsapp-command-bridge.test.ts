import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { authorizeAccountAccess, type AccountAuthorization } from '../operations/account-authorization';
import { createOperationalDatabase } from '../operations/testing/database';
import type { GovernedCommandResult, GovernedHealthcareCommandAdapter } from './governed-healthcare-command-adapter';
import {
  GovernedWhatsAppCommandBridge,
  type CommandPrincipal,
  type CommandPrincipalAuthority,
  type CommandReceipt,
  type GovernedWhatsAppCommandLedger,
  type VerifiedWhatsAppInbound,
} from './governed-whatsapp-command-bridge';

let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
let actor: AccountAuthorization;
let other: AccountAuthorization;
let ledger: PGliteLedger;
let calls = 0;

class PGliteLedger implements GovernedWhatsAppCommandLedger {
  async findPrincipal(senderRef: string): Promise<CommandPrincipal | null> {
    const row = (await fixture.sql().query(`select * from public.whatsmedi_whatsapp_command_principals where whatsapp_sender_ref=$1`, [senderRef])).rows[0] as Record<string, unknown> | undefined;
    return row ? this.principal(row) : null;
  }
  async claimReceipt(input: Omit<CommandReceipt, 'id' | 'status' | 'outcomeCode'>) {
    const inserted = (await fixture.sql().query(`insert into public.whatsmedi_whatsapp_command_receipts(account_id,authenticated_origin,message_id,command_version,command_fingerprint,status,audit_correlation_id) values($1,$2,$3,$4,$5,'claimed',$6) on conflict(account_id,authenticated_origin,message_id) do nothing returning *`, [input.accountId, input.origin, input.messageId, input.commandVersion, input.fingerprint, input.auditCorrelationId])).rows[0] as Record<string, unknown> | undefined;
    if (inserted) return { kind: 'claimed' as const, receipt: this.receipt(inserted) };
    const existing = (await fixture.sql().query(`select * from public.whatsmedi_whatsapp_command_receipts where account_id=$1 and authenticated_origin=$2 and message_id=$3`, [input.accountId, input.origin, input.messageId])).rows[0] as Record<string, unknown>;
    const receipt = this.receipt(existing);
    return receipt.fingerprint === input.fingerprint ? { kind: 'replay' as const, receipt } : { kind: 'conflict' as const, receipt };
  }
  async completeReceipt(input: { receiptId: string; principalId: string | null; status: 'completed' | 'denied' | 'unsupported' | 'failed'; outcomeCode: string; auditCorrelationId: string }) {
    await fixture.sql().query(`update public.whatsmedi_whatsapp_command_receipts set principal_id=$2,status=$3,outcome_code=$4,audit_correlation_id=$5,completed_at=now() where id=$1 and status='claimed'`, [input.receiptId, input.principalId, input.status, input.outcomeCode, input.auditCorrelationId]);
  }
  private principal(row: Record<string, unknown>): CommandPrincipal {
    return { id: String(row.id), senderRef: String(row.whatsapp_sender_ref), accountId: String(row.account_id), userId: String(row.user_id), tenantScope: String(row.tenant_scope), purpose: row.binding_purpose as CommandPrincipal['purpose'], capabilities: row.command_capabilities as CommandPrincipal['capabilities'], enrolmentApprovalRef: String(row.enrolment_approval_ref), policyVersion: String(row.policy_version), auditReference: String(row.audit_reference), expiresAt: new Date(String(row.expires_at)), revokedAt: row.revoked_at ? new Date(String(row.revoked_at)) : null };
  }
  private receipt(row: Record<string, unknown>): CommandReceipt {
    return { id: String(row.id), accountId: String(row.account_id), origin: row.authenticated_origin as 'meta_webhook', messageId: String(row.message_id), fingerprint: String(row.command_fingerprint), commandVersion: String(row.command_version), status: row.status as CommandReceipt['status'], outcomeCode: row.outcome_code ? String(row.outcome_code) : null, auditCorrelationId: String(row.audit_correlation_id) };
  }
}

const inbound = (overrides: Partial<VerifiedWhatsAppInbound> = {}): VerifiedWhatsAppInbound => ({ origin: 'meta_webhook', verification: 'verified', messageId: randomUUID(), correlationId: randomUUID(), senderRef: `wa-sender-${randomUUID()}`, commandVersion: 'v1', ...overrides });
const command = () => ({ intent: 'SEEKER_REQUEST_STATUS' as const, requestId: 'synthetic-request' });

async function addActor(role = 'owner'): Promise<AccountAuthorization> {
  const userId = randomUUID(); const accountId = randomUUID();
  await fixture.sql().query('insert into auth.users values($1,$2,now())', [userId, `wa-${userId.slice(0, 8)}`]);
  await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [accountId, userId]);
  await fixture.sql().query('insert into profiles values($1,$2,$3)', [userId, accountId, role]);
  return authorizeAccountAccess(fixture.db, { userId, requestedAccountId: accountId, minimumRole: 'agent' });
}

async function addLowPrivilegeMember() {
  const userId = randomUUID(); const accountId = randomUUID();
  await fixture.sql().query('insert into auth.users values($1,$2,now())', [userId, `wa-${userId.slice(0, 8)}`]);
  await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [accountId, userId]);
  await fixture.sql().query('insert into profiles values($1,$2,$3)', [userId, accountId, 'viewer']);
  return { userId, accountId };
}

async function enrol(owner: AccountAuthorization, senderRef: string, overrides: Partial<{ expiresAt: Date; revokedAt: Date | null; policyVersion: string; capabilities: string[]; accountId: string; userId: string }> = {}) {
  await fixture.sql().query(`insert into public.whatsmedi_whatsapp_command_principals(whatsapp_sender_ref,account_id,user_id,tenant_scope,binding_purpose,command_capabilities,enrolment_approval_ref,policy_version,audit_reference,expires_at,revoked_at,revoked_by) values($1,$2,$3,$4,'governed_healthcare_commands',$5,$6,$7,$8,$9,$10,$11)`, [senderRef, overrides.accountId ?? owner.accountId, overrides.userId ?? owner.userId, `tenant:${overrides.accountId ?? owner.accountId}`, overrides.capabilities ?? ['SEEKER_REQUEST_STATUS'], `approved:${randomUUID()}`, overrides.policyVersion ?? 'v1', `audit:${randomUUID()}`, overrides.expiresAt ?? new Date(Date.now() + 60_000), overrides.revokedAt ?? null, overrides.revokedAt ? owner.userId : null]);
}

function bridge(authority: CommandPrincipalAuthority = { issue: (input) => authorizeAccountAccess(fixture.db, input) }, now?: () => Date) {
  const adapter = { execute: async (context: { actor: AccountAuthorization }, received: { intent: string }): Promise<GovernedCommandResult> => { calls += 1; return { outcome: 'completed', proposal: { delivery: 'NO_SEND', kind: 'request_status', correlationId: 'synthetic' }, audit: { messageId: 'synthetic', correlationId: 'synthetic', actorAccountId: context.actor.accountId, intent: received.intent, outcome: 'completed', reason: null } }; } } as unknown as GovernedHealthcareCommandAdapter;
  return new GovernedWhatsAppCommandBridge(ledger, authority, adapter, now);
}

beforeAll(async () => {
  fixture = await createOperationalDatabase();
  await fixture.sql().exec((await readFile(join(process.cwd(), 'supabase/migrations/20261016120000_whatsmedi_governed_whatsapp_command_principals.sql'), 'utf8')).replace(/^\uFEFF/, ''));
  actor = await addActor(); other = await addActor(); ledger = new PGliteLedger();
}, 30000);
afterAll(async () => fixture?.close());

describe('governed WhatsApp command principal bridge', () => {
  it('uses a separately enrolled principal and a freshly issued branded authority, then records a scoped no-send outcome', async () => {
    const input = inbound(); await enrol(actor, input.senderRef);
    const result = await bridge().execute(input, command());
    expect(result).toMatchObject({ outcome: 'completed', delivery: 'NO_SEND', reason: null });
    expect(calls).toBeGreaterThan(0);
    const rows = (await fixture.sql().query('select account_id,status,principal_id,audit_correlation_id from public.whatsmedi_whatsapp_command_receipts where message_id=$1', [input.messageId])).rows;
    expect(rows).toHaveLength(1); expect(rows[0]).toMatchObject({ account_id: actor.accountId, status: 'completed', audit_correlation_id: input.correlationId });
  });

  it('denies unknown, phone-only, CRM-only, expired, revoked, wrong-account, wrong-tenant capability, and stale-principal inputs before command execution', async () => {
    const before = calls;
    await expect(bridge().execute(inbound(), command())).resolves.toMatchObject({ reason: 'principal_not_active' });
    const phoneOnly = inbound({ senderRef: '+15555550123' }); await expect(bridge().execute(phoneOnly, command())).resolves.toMatchObject({ reason: 'principal_not_active' });
    const crmOnly = inbound({ senderRef: 'crm-contact:untrusted' }); await expect(bridge().execute(crmOnly, command())).resolves.toMatchObject({ reason: 'principal_not_active' });
    const expired = inbound(); await enrol(actor, expired.senderRef); await expect(bridge(undefined, () => new Date(Date.now() + 120_000)).execute(expired, command())).resolves.toMatchObject({ reason: 'principal_not_active' });
    const revoked = inbound(); await enrol(actor, revoked.senderRef, { revokedAt: new Date() }); await expect(bridge().execute(revoked, command())).resolves.toMatchObject({ reason: 'principal_not_active' });
    const wrongAccount = inbound(); await enrol(actor, wrongAccount.senderRef, { accountId: other.accountId, userId: actor.userId }); await expect(bridge().execute(wrongAccount, command())).resolves.toMatchObject({ reason: 'authority_or_execution_denied' });
    const deniedCapability = inbound(); await enrol(actor, deniedCapability.senderRef, { capabilities: ['SEEKER_CANCEL_REQUEST'] }); await expect(bridge().execute(deniedCapability, command())).resolves.toMatchObject({ reason: 'capability_denied' });
    const lowPrivilege = await addLowPrivilegeMember(); const insufficientRole = inbound(); await enrol(actor, insufficientRole.senderRef, { accountId: lowPrivilege.accountId, userId: lowPrivilege.userId }); await expect(bridge().execute(insufficientRole, command())).resolves.toMatchObject({ reason: 'authority_or_execution_denied' });
    const stale = inbound(); await enrol(actor, stale.senderRef, { policyVersion: 'v0' }); await expect(bridge().execute(stale, command())).resolves.toMatchObject({ reason: 'principal_not_active' });
    expect(calls).toBe(before);
  });

  it('rejects forged authority, missing consent/unsupported commands, and provider referral ingress without exposing a send or secret', async () => {
    const forged = inbound(); await enrol(actor, forged.senderRef);
    const fakeAuthority: CommandPrincipalAuthority = { issue: async () => ({ accountId: actor.accountId, userId: actor.userId, role: 'owner' } as AccountAuthorization) };
    await expect(bridge(fakeAuthority).execute(forged, command())).resolves.toMatchObject({ outcome: 'denied', reason: 'authority_unavailable', delivery: 'NO_SEND' });
    const unsupported = inbound(); await enrol(actor, unsupported.senderRef);
    const unsupportedResult = await bridge().execute(unsupported, { intent: 'DISPENSE_MEDICINE', patient: 'do-not-leak' });
    expect(unsupportedResult).toMatchObject({ reason: 'unsupported_command', delivery: 'NO_SEND' }); expect(JSON.stringify(unsupportedResult)).not.toContain('do-not-leak');
    const referral = inbound(); await enrol(actor, referral.senderRef, { capabilities: ['SEEKER_REQUEST_STATUS', 'PROVIDER_SUBMIT_REFERRAL'] });
    await expect(bridge().execute(referral, { intent: 'PROVIDER_SUBMIT_REFERRAL' })).resolves.toMatchObject({ reason: 'provider_channel_unsupported', delivery: 'NO_SEND' });
  });

  it('makes identical replay non-consequential, conflicting replay fail closed, and concurrent duplicates converge on one receipt', async () => {
    const input = inbound(); await enrol(actor, input.senderRef); const local = bridge(); const before = calls;
    const [first, second] = await Promise.all([local.execute(input, command()), local.execute(input, command())]);
    expect([first.outcome, second.outcome]).toContain('completed'); expect(calls).toBe(before + 1);
    await expect(local.execute(input, { intent: 'SEEKER_REQUEST_STATUS', requestId: 'different' })).resolves.toMatchObject({ outcome: 'denied', reason: 'replay_conflict' });
    expect((await fixture.sql().query('select * from public.whatsmedi_whatsapp_command_receipts where message_id=$1', [input.messageId])).rows).toHaveLength(1);
  });

  it('admits a provider Accept only through an independently enrolled capability and keeps duplicate/revoked delivery non-consequential', async () => {
    const input = inbound();
    await enrol(actor, input.senderRef, { capabilities: ['PROVIDER_ACCEPT_REQUEST'] });
    const command = { intent: 'PROVIDER_ACCEPT_REQUEST', requestId: 'synthetic-request', version: 1, evidence: 'SYNTHETIC capacity confirmed', idempotencyKey: 'provider-accept-1' };
    const before = calls;
    const [first, second] = await Promise.all([bridge().execute(input, command), bridge().execute(input, command)]);
    expect([first.outcome, second.outcome]).toContain('completed');
    expect(calls).toBe(before + 1);
    const revoked = inbound();
    await enrol(actor, revoked.senderRef, { capabilities: ['PROVIDER_ACCEPT_REQUEST'], revokedAt: new Date() });
    await expect(bridge().execute(revoked, command)).resolves.toMatchObject({ outcome: 'denied', reason: 'principal_not_active' });
    expect(calls).toBe(before + 1);
  });

  it('keeps receipt and audit correlation tenant-scoped and never invokes transport or external side effects', async () => {
    const a = inbound(); const b = inbound({ messageId: a.messageId }); await enrol(actor, a.senderRef); await enrol(other, b.senderRef);
    await expect(bridge().execute(a, command())).resolves.toMatchObject({ outcome: 'completed', delivery: 'NO_SEND' });
    await expect(bridge().execute(b, command())).resolves.toMatchObject({ outcome: 'completed', delivery: 'NO_SEND' });
    const rows = (await fixture.sql().query('select account_id,message_id,audit_correlation_id from public.whatsmedi_whatsapp_command_receipts where message_id=$1 order by account_id', [a.messageId])).rows;
    expect(rows).toHaveLength(2); expect(new Set((rows as { account_id: string }[]).map((row) => row.account_id))).toEqual(new Set([actor.accountId, other.accountId]));
  });
});
