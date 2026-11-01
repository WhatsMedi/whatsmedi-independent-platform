import { describe, expect, it } from 'vitest';
import { SyntheticDiagnosticRequestStore, WhatsAppDiagnosticActionAssistant, type WhatsAppAssistantActor } from './whatsapp-action-assistant';

const actor: WhatsAppAssistantActor = { userId: 'wa-demo-seeker', accountId: 'acct-demo', tenantId: 'tenant-demo', personId: 'person-demo', role: 'seeker', consent: 'active' };
const event = (id: string, text = 'Request diagnostic test: CBC') => ({ eventId: id, senderId: actor.userId, tenantId: actor.tenantId, text, signatureVerified: true as const });

describe('WhatsApp diagnostic action assistant', () => {
  it('creates one pending governed request and is idempotent across a replay', async () => {
    const store = new SyntheticDiagnosticRequestStore();
    const assistant = new WhatsAppDiagnosticActionAssistant(store);
    const first = await assistant.receive(event('evt-1'), actor);
    expect(first.status).toBe('PENDING');
    expect(first.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect((await assistant.receive(event('evt-1'), actor)).status).toBe('UNAVAILABLE');
    expect(store.snapshot()).toHaveLength(1);
    expect(store.snapshot()[0]).toMatchObject({ id: first.requestId, status: 'PENDING', test: 'CBC' });
  });

  it('survives a recreated runtime and only returns the owned row', async () => {
    const initial = new SyntheticDiagnosticRequestStore();
    const first = await new WhatsAppDiagnosticActionAssistant(initial).receive(event('evt-2', 'Request diagnostic: HbA1c'), actor);
    const reopened = new SyntheticDiagnosticRequestStore(initial.snapshot());
    const row = await reopened.getForActor(first.requestId!, actor);
    expect(row).toMatchObject({ id: first.requestId, status: 'PENDING', test: 'HbA1c' });
    expect(await reopened.getForActor(first.requestId!, { ...actor, accountId: 'foreign' })).toBeNull();
  });

  it('rejects unsigned, wrong-tenant, revoked-consent and non-seeker actors', async () => {
    const assistant = new WhatsAppDiagnosticActionAssistant(new SyntheticDiagnosticRequestStore());
    expect((await assistant.receive({ ...event('evt-3'), signatureVerified: false as true }, actor)).status).toBe('UNAVAILABLE');
    expect((await assistant.receive({ ...event('evt-4'), tenantId: 'foreign' }, actor)).status).toBe('UNAVAILABLE');
    expect((await assistant.receive(event('evt-5'), { ...actor, consent: 'revoked' as 'active' })).status).toBe('UNAVAILABLE');
    expect((await assistant.receive(event('evt-6'), { ...actor, role: 'provider' as 'seeker' })).status).toBe('UNAVAILABLE');
  });
});
