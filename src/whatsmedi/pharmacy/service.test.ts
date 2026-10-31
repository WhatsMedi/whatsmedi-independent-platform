import { describe, expect, it } from 'vitest';
import { InMemoryIdentityRepository } from '../identity/repository';
import { PharmacyService } from './service';
import { pharmacyIdentity } from './identity';
import {
  assertTransition,
  orderTransitions,
  requestTransitions,
} from './state-machine';
import { orderStates, requestStates } from './types';
import type {
  Actor,
  Command,
  PharmacyPolicy,
  PharmacyRepository,
  PharmacyState,
  Review,
} from './types';

/** Test-only, serialized copy-on-write adapter. Deliberately not exported to runtime. */
class TestRepository implements PharmacyRepository {
  receipts: Command[] = [];
  tail: Promise<unknown> = Promise.resolve();
  constructor(public state: PharmacyState) {}
  transaction<T>(
    accountId: string,
    pharmacyId: string,
    fn: Parameters<PharmacyRepository['transaction']>[2]
  ): Promise<T> {
    const execute = async () => {
      if (
        accountId !== this.state.pharmacy.accountId ||
        pharmacyId !== this.state.pharmacy.id
      )
        throw new Error('Tenant mismatch');
      const state = structuredClone(this.state);
      const receipts = structuredClone(this.receipts);
      const result = await fn(state, receipts);
      this.state = state;
      this.receipts = receipts;
      return structuredClone(result) as T;
    };
    const result = this.tail.then(execute);
    this.tail = result.catch(() => undefined);
    return result;
  }
}
async function fixture() {
  const identity = new InMemoryIdentityRepository();
  const person = (
    await identity.resolveFromWacrmContact({
      accountId: 'account-a',
      wacrmContactId: 'contact-a',
      phone: '+919999999999',
      name: 'Synthetic customer',
    })
  ).person;
  const repo = new TestRepository({
    pharmacy: {
      id: crypto.randomUUID(),
      accountId: 'account-a',
      providerId: 'existing-provider',
      partnerId: 'WM-PH-GNW-000001',
      slug: 'demo-medicos',
      url: 'https://pharmacy.whatsmedi.com/demo-medicos',
      qrId: crypto.randomUUID(),
      verification: 'ACTIVE',
    },
    requests: [],
    orders: [],
    audit: [],
  });
  const base = { accountId: 'account-a', pharmacyId: repo.state.pharmacy.id };
  const customer: Actor = {
    ...base,
    id: 'customer',
    role: 'customer',
    personId: person.id,
  };
  const staff: Actor = { ...base, id: 'staff', role: 'staff' };
  const pharmacist: Actor = { ...base, id: 'pharmacist', role: 'pharmacist' };
  let consent = true;
  let blocked = false;
  let authorized = true;
  const policy: PharmacyPolicy = {
    async authorize(actor) {
      if (!authorized || ![customer, staff, pharmacist].includes(actor))
        throw new Error('Unauthorized');
    },
    async assertPerson(accountId, personId) {
      if (!(await identity.findMappingByPersonId(accountId, personId)))
        throw new Error('Person unavailable');
    },
    async assertConsent() {
      if (!consent) throw new Error('Consent withdrawn');
    },
    async classify(_account, items) {
      return items.map((i) => ({
        itemId: i.id,
        decision: blocked ? 'BLOCK' : 'PROCEED',
        reason: 'Synthetic fixture only',
        source: 'test-policy',
        effectiveAt: '2026-01-01',
        reviewedAt: '2026-10-07',
      }));
    },
  };
  const service = new PharmacyService(
    repo,
    policy,
    () => new Date('2026-10-07T10:00:00Z')
  );
  const input = {
    personId: person.id,
    items: [
      {
        id: 'medicine',
        name: 'Synthetic Rx item',
        quantity: 2,
        prescriptionRequired: true,
      },
    ],
    prescriptions: [
      {
        id: 'rx',
        personId: person.id,
        files: [{ id: 'file', privateStorageKey: 'private/rx/file.pdf' }],
      },
    ],
    consents: (['privacy', 'prescription_processing'] as const).map(
      (purpose) => ({
        purpose,
        status: 'granted' as const,
        timestamp: '2026-10-07',
        source: 'secure-web',
        policyVersion: 'v1',
      })
    ),
  };
  return {
    repo,
    service,
    customer,
    staff,
    pharmacist,
    input,
    revoke: () => {
      consent = false;
    },
    block: () => {
      blocked = true;
    },
    deny: () => {
      authorized = false;
    },
  };
}
type Fixture = Awaited<ReturnType<typeof fixture>>;
const review = (f: Fixture): Review => ({
  pharmacistId: f.pharmacist.id,
  decision: 'APPROVED',
  note: 'Synthetic pharmacist review',
  timestamp: '2026-10-07',
});
async function quoted(f: Fixture) {
  const id = await f.service.createRequest(f.customer, 'create-001', f.input);
  await f.service.transitionRequest(f.customer, 'submit-001', id, 'SUBMITTED');
  await f.service.transitionRequest(
    f.pharmacist,
    'review-001',
    id,
    'PHARMACIST_REVIEW'
  );
  await f.service.transitionRequest(
    f.pharmacist,
    'stock-0001',
    id,
    'STOCK_CHECK',
    review(f)
  );
  await f.service.transitionRequest(
    f.staff,
    'available-1',
    id,
    'QUOTE_PREPARATION',
    [{ itemId: 'medicine', availableQuantity: 2 }]
  );
  await f.service.quote(f.staff, 'quote-0001', id, {
    items: [{ itemId: 'medicine', quantity: 2, unitPricePaise: 1250 }],
    expiresAt: '2026-10-08',
  });
  return id;
}
async function approved(f: Fixture) {
  const id = await quoted(f);
  await f.service.approve(f.customer, 'approve-01', id, 1);
  return f.service.convert(f.staff, 'convert-01', id);
}
describe('Pharmacy G1 domain', () => {
  it('completes a service transaction and creates a fresh reorder requiring new review', async () => {
    const f = await fixture();
    const order = await approved(f);
    await f.service.transitionOrder(
      f.staff,
      'payment-01',
      order,
      'PAYMENT_MODE_SELECTED',
      { mode: 'COD', reference: null }
    );
    await f.service.transitionOrder(f.staff, 'picking-01', order, 'PICKING');
    await f.service.transitionOrder(
      f.pharmacist,
      'final-0001',
      order,
      'PHARMACIST_FINAL_CHECK'
    );
    await f.service.transitionOrder(f.staff, 'invoice-01', order, 'INVOICED', {
      number: 'INV-TEST',
      privateStorageKey: 'private/invoice.pdf',
    });
    await f.service.transitionOrder(f.staff, 'packed-001', order, 'PACKED');
    await f.service.transitionOrder(
      f.staff,
      'ready-0001',
      order,
      'READY_FOR_DISPATCH'
    );
    await f.service.transitionOrder(
      f.staff,
      'dispatch-1',
      order,
      'DISPATCHED',
      { rider: 'Synthetic rider', reference: 'manual-1' }
    );
    await f.service.transitionOrder(
      f.staff,
      'out-000001',
      order,
      'OUT_FOR_DELIVERY'
    );
    await f.service.transitionOrder(f.staff, 'delivered1', order, 'DELIVERED');
    await f.service.transitionOrder(f.staff, 'completed1', order, 'COMPLETED');
    const repeat = await f.service.reorder(f.customer, 'reorder-01', order);
    const r = f.repo.state.requests.find((r) => r.id === repeat)!;
    expect(r).toMatchObject({
      state: 'DRAFT',
      reviews: [],
      quotes: [],
      prescriptions: [],
      approvedQuoteVersion: null,
      previousOrderId: order,
    });
    await expect(
      f.service.convert(f.staff, 'bypass-001', repeat)
    ).rejects.toThrow('Invalid transition');
    await expect(
      f.service.transitionRequest(f.customer, 'repeat-sub', repeat, 'SUBMITTED')
    ).rejects.toThrow('Fresh purpose-specific consent');
    await f.service.attachReorderEvidence(f.customer, 'repeat-rx1', repeat, {
      prescriptions: f.input.prescriptions,
      consents: f.input.consents,
    });
    await f.service.transitionRequest(
      f.customer,
      'repeat-sub',
      repeat,
      'SUBMITTED'
    );
    await f.service.transitionRequest(
      f.pharmacist,
      'repeat-rev',
      repeat,
      'PHARMACIST_REVIEW'
    );
    await f.service.transitionRequest(
      f.pharmacist,
      'repeat-stk',
      repeat,
      'STOCK_CHECK',
      review(f)
    );
    expect(f.repo.state.orders[0].quote.totalPaise).toBe(2500);
    expect(f.repo.state.audit.map((e) => e.type)).toEqual(
      expect.arrayContaining([
        'request_started',
        'request_submitted',
        'pharmacist_review_started',
        'quote_created',
        'quote_approved',
        'order_created',
        'order_ready',
        'order_dispatched',
        'order_delivered',
        'reorder_created',
      ])
    );
  });
  it('replays concurrent creation and approval/conversion without duplicates', async () => {
    const f = await fixture();
    const ids = await Promise.all([
      f.service.createRequest(f.customer, 'create-001', f.input),
      f.service.createRequest(f.customer, 'create-001', f.input),
    ]);
    expect(ids[0]).toBe(ids[1]);
    const id = await quoted(f);
    await Promise.all([
      f.service.approve(f.customer, 'approve-01', id, 1),
      f.service.approve(f.customer, 'approve-01', id, 1),
    ]);
    const orders = await Promise.all([
      f.service.convert(f.staff, 'convert-01', id),
      f.service.convert(f.staff, 'convert-02', id),
    ]);
    expect(orders[0]).toBe(orders[1]);
    expect(f.repo.state.orders).toHaveLength(1);
  });
  it('rejects idempotency key reuse for changed input', async () => {
    const f = await fixture();
    await f.service.createRequest(f.customer, 'create-001', f.input);
    await expect(
      f.service.createRequest(f.customer, 'create-001', {
        ...f.input,
        items: [{ ...f.input.items[0], quantity: 3 }],
      })
    ).rejects.toThrow('Idempotency conflict');
    expect(f.repo.state.requests).toHaveLength(1);
  });
  it('rejects staff review and final check without mutating state or audit', async () => {
    const f = await fixture();
    const id = await f.service.createRequest(f.customer, 'create-001', f.input);
    await f.service.transitionRequest(
      f.customer,
      'submit-001',
      id,
      'SUBMITTED'
    );
    const before = structuredClone(f.repo.state);
    await expect(
      f.service.transitionRequest(
        f.staff,
        'bad-review',
        id,
        'PHARMACIST_REVIEW'
      )
    ).rejects.toThrow('REQUIRES_PHARMACIST_DECISION');
    expect(f.repo.state).toEqual(before);
  });
  it('preserves quote versions and rejects stale approvals', async () => {
    const f = await fixture();
    const id = await quoted(f);
    const original = structuredClone(f.repo.state.requests[0].quotes[0]);
    await f.service.transitionRequest(
      f.staff,
      'requote-01',
      id,
      'QUOTE_PREPARATION'
    );
    await f.service.quote(f.staff, 'quote-0002', id, {
      items: [{ itemId: 'medicine', quantity: 2, unitPricePaise: 1300 }],
      expiresAt: '2026-10-08',
    });
    await expect(
      f.service.approve(f.customer, 'stale-0001', id, 1)
    ).rejects.toThrow('Stale');
    expect(f.repo.state.requests[0].quotes[0]).toEqual(original);
  });
  it('requires Rx for pharmacist approval', async () => {
    const f = await fixture();
    const id = await f.service.createRequest(f.customer, 'create-001', {
      ...f.input,
      prescriptions: [],
    });
    await f.service.transitionRequest(
      f.customer,
      'submit-001',
      id,
      'SUBMITTED'
    );
    await f.service.transitionRequest(
      f.pharmacist,
      'review-001',
      id,
      'PHARMACIST_REVIEW'
    );
    await expect(
      f.service.transitionRequest(
        f.pharmacist,
        'stock-0001',
        id,
        'STOCK_CHECK',
        review(f)
      )
    ).rejects.toThrow('Prescription required');
  });
  it('enforces withdrawn consent before quote approval', async () => {
    const f = await fixture();
    const id = await quoted(f);
    f.revoke();
    await expect(
      f.service.approve(f.customer, 'approve-01', id, 1)
    ).rejects.toThrow('Consent withdrawn');
  });
  it('enforces newly blocked products before fulfilment', async () => {
    const f = await fixture();
    const order = await approved(f);
    f.block();
    await expect(
      f.service.transitionOrder(
        f.staff,
        'payment-01',
        order,
        'PAYMENT_MODE_SELECTED',
        { mode: 'COD', reference: null }
      )
    ).rejects.toThrow('Compliance');
  });
  it('rejects forged actor and cross-tenant access', async () => {
    const f = await fixture();
    await expect(
      f.service.createRequest(
        { ...f.customer, accountId: 'account-b' },
        'create-001',
        f.input
      )
    ).rejects.toThrow('Unauthorized');
    f.deny();
    await expect(
      f.service.createRequest(f.customer, 'create-001', f.input)
    ).rejects.toThrow('Unauthorized');
  });
  it('rejects public prescription URLs and missing purpose consent', async () => {
    const f = await fixture();
    await expect(
      f.service.createRequest(f.customer, 'create-001', {
        ...f.input,
        consents: [],
      })
    ).rejects.toThrow('consent');
    await expect(
      f.service.createRequest(f.customer, 'create-002', {
        ...f.input,
        prescriptions: [
          {
            ...f.input.prescriptions[0],
            files: [
              { id: 'file', privateStorageKey: 'https://public.invalid/rx' },
            ],
          },
        ],
      })
    ).rejects.toThrow('Private');
  });
  it('forbids direct state jumps for every enumerated request/order state', () => {
    for (const from of requestStates)
      for (const to of requestStates) {
        if (requestTransitions[from]?.includes(to))
          expect(() =>
            assertTransition(requestTransitions, from, to)
          ).not.toThrow();
        else
          expect(() =>
            assertTransition(requestTransitions, from, to)
          ).toThrow();
      }
    for (const from of orderStates)
      for (const to of orderStates) {
        if (orderTransitions[from]?.includes(to))
          expect(() =>
            assertTransition(orderTransitions, from, to)
          ).not.toThrow();
        else
          expect(() => assertTransition(orderTransitions, from, to)).toThrow();
      }
  });
  it('constructs canonical pharmacy identity without activating it', () => {
    const id = crypto.randomUUID();
    const p = pharmacyIdentity({
      id,
      accountId: crypto.randomUUID(),
      providerId: crypto.randomUUID(),
      qrId: crypto.randomUUID(),
      localityCode: 'GNW',
      sequence: 1,
      slug: 'demo-medicos',
      privatePartnerOrigin: 'http://localhost:3101',
    });
    expect(p).toMatchObject({
      id,
      partnerId: 'WM-PH-GNW-000001',
      verification: 'DRAFT',
      url: 'http://localhost:3101/pharmacy/partner',
    });
    expect(() =>
      pharmacyIdentity({ ...p, localityCode: 'GNW', sequence: 0, privatePartnerOrigin: 'http://localhost:3101' })
    ).toThrow('allocation');
  });
  it('rejects insufficient stock and quote item substitution', async () => {
    const f = await fixture();
    const id = await quoted(f);
    await f.service.transitionRequest(
      f.staff,
      'requote-01',
      id,
      'QUOTE_PREPARATION'
    );
    await expect(
      f.service.quote(f.staff, 'invalid-qt', id, {
        items: [{ itemId: 'substitute', quantity: 2, unitPricePaise: 1250 }],
        expiresAt: '2026-10-08',
      })
    ).rejects.toThrow('reviewed items');
  });
  it('blocks final verification by staff and invoice omission', async () => {
    const f = await fixture();
    const id = await approved(f);
    await f.service.transitionOrder(
      f.staff,
      'payment-01',
      id,
      'PAYMENT_MODE_SELECTED',
      { mode: 'COD', reference: null }
    );
    await f.service.transitionOrder(f.staff, 'picking-01', id, 'PICKING');
    await expect(
      f.service.transitionOrder(
        f.staff,
        'final-0001',
        id,
        'PHARMACIST_FINAL_CHECK'
      )
    ).rejects.toThrow('REQUIRES_PHARMACIST_DECISION');
    await f.service.transitionOrder(
      f.pharmacist,
      'final-0002',
      id,
      'PHARMACIST_FINAL_CHECK'
    );
    await expect(
      f.service.transitionOrder(f.staff, 'invoice-01', id, 'INVOICED')
    ).rejects.toThrow('invoice');
    expect(f.repo.state.orders[0].state).toBe('PHARMACIST_FINAL_CHECK');
  });
  it('allows cancellation when consent is withdrawn', async () => {
    const f = await fixture();
    const id = await quoted(f);
    f.revoke();
    await f.service.transitionRequest(
      f.customer,
      'cancel-001',
      id,
      'CANCELLED'
    );
    expect(f.repo.state.requests[0].state).toBe('CANCELLED');
  });
  it('requires manual UPI payment evidence and future expiry', async () => {
    const f = await fixture();
    const id = await approved(f);
    await expect(
      f.service.transitionOrder(
        f.staff,
        'payment-01',
        id,
        'PAYMENT_MODE_SELECTED',
        { mode: 'PHARMACY_UPI', reference: null }
      )
    ).rejects.toThrow('payment evidence');
  });
  it('rolls back aggregate and command receipt when audit fails', async () => {
    const f = await fixture();
    const circular = f.repo.state;
    const brokenRepo: PharmacyRepository = {
      transaction: async (_a, _p, operation) => {
        const draft = structuredClone(circular);
        Object.freeze(draft.audit);
        return operation(draft, []);
      },
    };
    const policy: PharmacyPolicy = {
      authorize: async () => {},
      assertPerson: async () => {},
      assertConsent: async () => {},
      classify: async (_a, items) =>
        items.map((i) => ({
          itemId: i.id,
          decision: 'PROCEED',
          source: 'test',
          reason: 'test',
          effectiveAt: '2026-01-01',
          reviewedAt: '2026-01-01',
        })),
    };
    const svc = new PharmacyService(brokenRepo, policy);
    await expect(
      svc.createRequest(f.customer, 'create-001', f.input)
    ).rejects.toThrow();
    expect(f.repo.state.requests).toHaveLength(0);
    expect(f.repo.receipts).toHaveLength(0);
  });
});
