import { createHash } from 'node:crypto';
import { AgentCapabilityGate } from '../agent-runtime/capability-gate';
import type { Actor } from './types';

export const programmeOperations = new Set([
  'request-address',
  'rx-intake',
  'rx-structure',
  'rx-confirm',
  'application-save',
  'family-grant',
  'family-revoke',
  'application-submit',
  'application-review',
  'application-live',
  'file-register',
  'file-complete',
  'file-access',
  'quote-clarify',
  'partial-stock',
  'refill',
  'support-resolve',
  'assist-audit',
  'jobs',
  'outbox-claim',
  'outbox-finish',
  'order-economics',
  'member',
  'credential',
  'assignment',
  'document',
  'verify',
  'live',
  'consent',
  'rule',
  'profile',
  'support',
  'create',
  'request',
  'quote',
  'approve',
  'convert',
  'order',
  'reorder',
  'reorder-evidence',
]);
export function validateCommand(value: unknown) {
  if (!value || typeof value !== 'object')
    throw Object.assign(new Error('Command required'), { code: '22023' });
  const body = value as Record<string, unknown>;
  if (
    typeof body.pharmacyId !== 'string' ||
    !/^[a-f0-9-]{36}$/i.test(body.pharmacyId) ||
    typeof body.operation !== 'string' ||
    !programmeOperations.has(body.operation) ||
    !body.payload ||
    typeof body.payload !== 'object' ||
    Array.isArray(body.payload)
  )
    throw Object.assign(new Error('Invalid Pharmacy command'), {
      code: '22023',
    });
  return {
    pharmacyId: body.pharmacyId,
    operation: body.operation,
    payload: body.payload as Record<string, unknown>,
  };
}
export function validateFile(bytes: Uint8Array, mime: string) {
  if (bytes.length < 4 || bytes.length > 5 * 1024 * 1024)
    throw Object.assign(new Error('File must be between 4 bytes and 5 MB'), {
      code: '22023',
    });
  const pdf = Buffer.from(bytes.subarray(0, 5)).toString() === '%PDF-';
  const png =
    bytes.length >= 8 &&
    Buffer.from(bytes.subarray(0, 8)).equals(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    );
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (!(
    (mime === 'application/pdf' && pdf) ||
    (mime === 'image/png' && png) ||
    (mime === 'image/jpeg' && jpeg)
  ))
    throw Object.assign(new Error('Use a valid PDF, PNG or JPEG'), {
      code: '22023',
    });
  return createHash('sha256').update(bytes).digest('hex');
}
export function requireSameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || new URL(request.url).origin !== origin)
    throw Object.assign(new Error('Same-origin request required'), {
      code: '42501',
    });
}
export function whatsAppNavigation(
  url: string,
  purpose: 'support' | 'entry' | 'refill'
) {
  const parsed = new URL(url);
  if (
    parsed.protocol !== 'https:' ||
    parsed.hostname !== 'pharmacy.whatsmedi.com'
  )
    throw new Error('Secure Pharmacy link required');
  return {
    purpose,
    text: `Continue securely with your pharmacy: ${parsed.href}`,
    containsPrescription: false,
    containsQuote: false,
    regulatedCommerce: false,
    requiresCommunicationConsent: true,
    humanHandoff: true,
  };
}
export function safeAssist(
  actor: Actor,
  task: string,
  context: { state: string; items: { name: string; quantity: number }[] },
  generated?: string
) {
  const gate = new AgentCapabilityGate().check(
    {
      id: 'pharmacy-assist',
      name: 'Pharmacy assist',
      description: 'Human-reviewed assistance',
      version: '1',
      capabilities: ['human.handoff'],
      allowedPurposes: ['medication_action'],
      enabled: true,
    },
    'human.handoff'
  );
  if (!gate.allowed || !['staff', 'pharmacist'].includes(actor.role))
    throw new Error('Assistance member required');
  if (
    ![
      'summary',
      'support-draft',
      'structure',
      'triage',
      'translation',
      'rx-extraction',
      'knowledge',
    ].includes(task)
  )
    throw Object.assign(new Error('REQUIRES_PHARMACIST_DECISION'), {
      code: '42501',
    });
  return {
    task,
    proposal:
      generated ??
      `Request ${context.state.toLowerCase().replaceAll('_', ' ')}. ${context.items.length} medicine item(s). Ask the pharmacist to review the prescription and confirm availability.`,
    boundary: 'REQUIRES_PHARMACIST_DECISION',
    executionAuthorized: false,
    source: generated ? 'governed_model' : 'manual_fallback',
    reviewRequired: true,
    provenance: {
      contextDigest: createHash('sha256')
        .update(JSON.stringify(context))
        .digest('hex'),
      generatedAt: new Date().toISOString(),
      source: generated ? 'governed_model' : 'manual_fallback',
      outputDigest: generated
        ? createHash('sha256').update(generated).digest('hex')
        : null,
      task,
    },
  };
}
export function pilotMetrics(
  events: { event: string; occurred_at: string }[],
  orders: {
    data: {
      state: string;
      quote?: { totalPaise: number };
      payment?: { mode: string };
    };
    created_at: string;
  }[],
  supportCount: number
) {
  const count = (name: string) => events.filter((e) => e.event === name).length;
  const completed = orders.filter((o) => o.data.state === 'COMPLETED');
  return {
    successfullyDeliveredOrders: count('order_delivered'),
    repeatCompletedOrders: count('reorder_completed'),
    completedOrders: completed.length,
    requestToQuote: count('request_submitted')
      ? count('quote_sent') / count('request_submitted')
      : null,
    quoteToOrder: count('quote_sent')
      ? count('order_created') / count('quote_sent')
      : null,
    supportLoad: supportCount,
    orderValuePaise: completed.reduce(
      (n, o) => n + (o.data.quote?.totalPaise ?? 0),
      0
    ),
    deliveryCostPaise: null,
    paymentCostPaise: null,
    revenuePaise: null,
    contributionPaise: null,
    economicsMeasured: false,
  };
}
