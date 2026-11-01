import crypto from 'node:crypto';
import {
  ActionExecutor,
  ActionRegistry,
  type ActionRequest,
  type ActionResult,
} from '../medcaregpt/action-execution';

export type WhatsAppAssistantActor = Readonly<{
  userId: string;
  accountId: string;
  tenantId: string;
  personId: string;
  role: 'seeker';
  consent: 'active';
}>;

export type DiagnosticRequest = Readonly<{
  id: string;
  tenantId: string;
  accountId: string;
  personId: string;
  test: string;
  status: 'PENDING';
  idempotencyKey: string;
  correlationId: string;
  createdAt: string;
}>;

export interface DiagnosticRequestStore {
  createPending(input: Omit<DiagnosticRequest, 'id' | 'status' | 'createdAt'>): Promise<DiagnosticRequest>;
  findByIdempotency(input: Pick<DiagnosticRequest, 'tenantId' | 'accountId' | 'idempotencyKey'>): Promise<DiagnosticRequest | null>;
  getForActor(id: string, actor: Pick<WhatsAppAssistantActor, 'tenantId' | 'accountId' | 'personId'>): Promise<DiagnosticRequest | null>;
}

/**
 * Development-only durable adapter. Its snapshot is intentionally explicit so
 * tests can close/recreate the process and prove restart recovery. Production
 * wiring must supply a database-backed implementation; this class never claims
 * hosted persistence.
 */
export class SyntheticDiagnosticRequestStore implements DiagnosticRequestStore {
  private readonly rows = new Map<string, DiagnosticRequest>();

  constructor(snapshot: readonly DiagnosticRequest[] = []) {
    for (const row of snapshot) this.rows.set(row.id, row);
  }

  async createPending(input: Omit<DiagnosticRequest, 'id' | 'status' | 'createdAt'>) {
    const existing = await this.findByIdempotency(input);
    if (existing) return existing;
    const row: DiagnosticRequest = {
      ...input,
      id: crypto.randomUUID(),
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    };
    this.rows.set(row.id, row);
    return row;
  }

  async findByIdempotency(input: Pick<DiagnosticRequest, 'tenantId' | 'accountId' | 'idempotencyKey'>) {
    return [...this.rows.values()].find((row) =>
      row.tenantId === input.tenantId &&
      row.accountId === input.accountId &&
      row.idempotencyKey === input.idempotencyKey
    ) ?? null;
  }

  async getForActor(id: string, actor: Pick<WhatsAppAssistantActor, 'tenantId' | 'accountId' | 'personId'>) {
    const row = this.rows.get(id);
    if (!row || row.tenantId !== actor.tenantId || row.accountId !== actor.accountId || row.personId !== actor.personId) return null;
    return row;
  }

  snapshot() { return [...this.rows.values()]; }
}

export type VerifiedWhatsAppActionMessage = Readonly<{
  eventId: string;
  senderId: string;
  tenantId: string;
  text: string;
  signatureVerified: true;
}>;

export type DiagnosticActionResponse = Readonly<{
  status: 'PENDING' | 'REJECTED' | 'UNAVAILABLE';
  requestId?: string;
  message: string;
  action: ActionResult;
}>;

/**
 * Small governed bridge from a verified WhatsApp event to the existing
 * MedCareGPT ActionExecutor. It parses only a narrow diagnostic request and
 * never lets model text or client-supplied account/tenant IDs become authority.
 */
export class WhatsAppDiagnosticActionAssistant {
  private readonly seenEvents = new Set<string>();
  private readonly executor: ActionExecutor;

  constructor(private readonly store: DiagnosticRequestStore) {
    const registry = new ActionRegistry();
    registry.register({
      definition: {
        actionId: 'whatsapp.diagnostics.request',
        capability: 'diagnostics.request',
        risk: 'moderate',
        requiresConsent: true,
        requiresConfirmation: false,
        humanReviewRequired: false,
      },
      handler: {
        execute: async ({ request }) => {
          const input = request.input as { test: string; tenantId: string };
          const created = await this.store.createPending({
            tenantId: input.tenantId,
            accountId: request.accountId,
            personId: request.personId,
            test: input.test,
            idempotencyKey: request.idempotencyKey,
            correlationId: request.correlationId,
          });
          return { message: `Diagnostic request ${created.id} is pending provider review.`, data: created };
        },
      },
    });
    this.executor = new ActionExecutor(registry);
  }

  async receive(message: VerifiedWhatsAppActionMessage, actor: WhatsAppAssistantActor): Promise<DiagnosticActionResponse> {
    if (!message.signatureVerified || message.senderId.trim() !== actor.userId) return this.unavailable('Verified sender identity is required.');
    if (message.tenantId !== actor.tenantId || actor.role !== 'seeker' || actor.consent !== 'active') return this.unavailable('Authorized seeker consent and tenant membership are required.');
    if (this.seenEvents.has(message.eventId)) return this.unavailable('This inbound event was already processed.');
    this.seenEvents.add(message.eventId);
    const match = /^request diagnostic(?: test)?[: ]+(.+)$/i.exec(message.text.trim());
    if (!match?.[1]?.trim()) return this.unavailable('Tell me the diagnostic test you want to request.');
    const idempotencyKey = `whatsapp:${message.senderId}:${message.eventId}`;
    const request: ActionRequest = {
      actionId: 'whatsapp.diagnostics.request',
      capability: 'diagnostics.request',
      accountId: actor.accountId,
      personId: actor.personId,
      correlationId: crypto.randomUUID(),
      idempotencyKey,
      input: { test: match[1].trim().slice(0, 160), tenantId: actor.tenantId },
      consentGranted: true,
      userConfirmed: true,
    };
    const action = await this.executor.execute(request);
    if (action.status !== 'completed') return { status: 'REJECTED', message: action.message, action };
    const row = action.data as DiagnosticRequest;
    return { status: 'PENDING', requestId: row.id, message: action.message, action };
  }

  private unavailable(message: string): DiagnosticActionResponse {
    const action: ActionResult = {
      actionId: 'whatsapp.diagnostics.request', status: 'rejected', correlationId: '', idempotencyKey: '', message,
      audit: { actionId: 'whatsapp.diagnostics.request', capability: 'diagnostics.request', accountId: '', personId: '', correlationId: '', idempotencyKey: '', risk: 'moderate', status: 'rejected', timestamp: new Date().toISOString() },
    };
    return { status: 'UNAVAILABLE', message, action };
  }
}
