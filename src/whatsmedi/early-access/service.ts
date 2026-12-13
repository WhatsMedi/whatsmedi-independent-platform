import { createHash, randomUUID } from 'node:crypto';
import type { EarlyAccessInput } from './contract';

export type RegistrationResult = { kind: 'created' | 'duplicate'; registrationId: string; correlationId: string };
export type RegistrationRecord = EarlyAccessInput & { id: string; tenantId: string; idempotencyKey: string; payloadHash: string; correlationId: string; privacyNoticeVersion: string; status: 'recorded'; createdAt: string };
export interface EarlyAccessStore { create(record: RegistrationRecord): Promise<void>; findByIdempotency(tenantId: string, idempotencyKey: string): Promise<RegistrationRecord | null>; findByAudienceEmail(tenantId: string, audience: string, email: string): Promise<RegistrationRecord | null>; }
export class EarlyAccessConflictError extends Error {}
export const hashEarlyAccessPayload = (input: EarlyAccessInput) => createHash('sha256').update(JSON.stringify(input)).digest('hex');

export async function registerEarlyAccess(store: EarlyAccessStore, args: { tenantId: string; input: EarlyAccessInput; idempotencyKey: string; privacyNoticeVersion: string; correlationId?: string; now?: () => Date; }): Promise<RegistrationResult> {
  const payloadHash = hashEarlyAccessPayload(args.input);
  const findExisting = async (): Promise<RegistrationResult | null> => {
    const byKey = await store.findByIdempotency(args.tenantId, args.idempotencyKey);
    if (byKey) {
      if (byKey.payloadHash !== payloadHash) throw new EarlyAccessConflictError('Idempotency key cannot be reused for another request');
      return { kind: 'duplicate', registrationId: byKey.id, correlationId: byKey.correlationId };
    }
    const byAudience = await store.findByAudienceEmail(args.tenantId, args.input.audience, args.input.email);
    if (byAudience) {
      // One request per audience/email. Never silently acknowledge changed pharmacy premises.
      const pharmacy = (value: EarlyAccessInput) => value.audience === 'provider_organization' && value.organizationType?.trim().toUpperCase() === 'PHARMACY';
      if ((pharmacy(args.input) || pharmacy(byAudience)) && byAudience.payloadHash !== payloadHash)
        throw new EarlyAccessConflictError('Existing pharmacy interest request differs');
      return { kind: 'duplicate', registrationId: byAudience.id, correlationId: byAudience.correlationId };
    }
    return null;
  };
  const existing = await findExisting();
  if (existing) return existing;
  const record: RegistrationRecord = { ...args.input, id: randomUUID(), tenantId: args.tenantId, idempotencyKey: args.idempotencyKey, payloadHash, correlationId: args.correlationId ?? randomUUID(), privacyNoticeVersion: args.privacyNoticeVersion, status: 'recorded', createdAt: (args.now ?? (() => new Date()))().toISOString() };
  try {
    await store.create(record);
  } catch (error) {
    // A concurrent insert can win between the lookup and the unique-constrained insert.
    // Re-read durable state; return only its confirmed receipt, not a fabricated success.
    if (!(error instanceof EarlyAccessConflictError)) throw error;
    const winner = await findExisting();
    if (!winner) throw error;
    return winner;
  }
  return { kind: 'created', registrationId: record.id, correlationId: record.correlationId };
}

export class MemoryEarlyAccessStore implements EarlyAccessStore {
  private readonly records: RegistrationRecord[] = [];
  async create(record: RegistrationRecord) { if (this.records.some(r => r.tenantId === record.tenantId && (r.idempotencyKey === record.idempotencyKey || (r.audience === record.audience && r.email === record.email)))) throw new EarlyAccessConflictError('Duplicate registration'); this.records.push(record); }
  async findByIdempotency(tenantId: string, idempotencyKey: string) { return this.records.find(r => r.tenantId === tenantId && r.idempotencyKey === idempotencyKey) ?? null; }
  async findByAudienceEmail(tenantId: string, audience: string, email: string) { return this.records.find(r => r.tenantId === tenantId && r.audience === audience && r.email === email) ?? null; }
  snapshot() { return [...this.records]; }
  clear() { this.records.splice(0, this.records.length); }
}
