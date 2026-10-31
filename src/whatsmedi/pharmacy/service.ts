import {
  assertTransition,
  orderTransitions,
  requestTransitions,
} from './state-machine';
import type {
  Actor,
  MedicineRequest,
  Order,
  OrderState,
  PharmacyPolicy,
  PharmacyRepository,
  PharmacyState,
  Quote,
  RequestState,
  Review,
} from './types';

const requireThat = (value: unknown, message: string) => {
  if (!value) throw new Error(message);
};
const privateKey = (value: string) =>
  !!value.trim() &&
  !value.includes('://') &&
  !value.startsWith('/') &&
  !value.split('/').includes('..');

/** Framework-independent domain service. No database, WhatsApp or AI client is permitted here. */
export class PharmacyService {
  constructor(
    private readonly repository: PharmacyRepository,
    private readonly policy: PharmacyPolicy,
    private readonly now = () => new Date()
  ) {}

  private async run(
    actor: Actor,
    key: string,
    payload: unknown[],
    operation: (state: PharmacyState) => string | Promise<string>
  ) {
    await this.policy.authorize(actor);
    requireThat(
      key.trim().length >= 8 && key.length <= 200,
      'Invalid idempotency key'
    );
    const fingerprint = JSON.stringify(payload);
    return this.repository.transaction(
      actor.accountId,
      actor.pharmacyId,
      async (state, receipts) => {
        requireThat(
          state.pharmacy.accountId === actor.accountId &&
            state.pharmacy.id === actor.pharmacyId,
          'Tenant mismatch'
        );
        requireThat(
          state.pharmacy.verification === 'ACTIVE',
          'Pharmacy is not active'
        );
        const receipt = receipts.find((r) => r.key === key);
        if (receipt) {
          requireThat(
            receipt.actorId === actor.id && receipt.fingerprint === fingerprint,
            'Idempotency conflict'
          );
          return receipt.result;
        }
        const entity =
          state.requests.find((r) => r.id === payload[1]) ??
          state.orders.find((o) => o.id === payload[1]);
        if (entity) {
          const request =
            'requestId' in entity
              ? this.request(state, actor, entity.requestId)
              : this.request(state, actor, entity.id);
          if (
            [
              'CANCELLED',
              'REJECTED',
              'EXPIRED',
              'OUT_OF_STOCK',
              'SUPPORT_HOLD',
              'DELIVERY_FAILED',
              'RTS',
              'RETURNED',
              'PAYMENT_FAILED',
            ].includes(String(payload[2]))
          ) {
            await this.policy.assertPerson(actor.accountId, request.personId);
          } else await this.safe(actor, request.personId, request.items);
        }
        const result = await operation(state);
        receipts.push({ key, actorId: actor.id, fingerprint, result });
        return result;
      }
    );
  }
  private request(state: PharmacyState, actor: Actor, id: string) {
    const request = state.requests.find(
      (r) =>
        r.id === id &&
        r.pharmacyId === actor.pharmacyId &&
        r.accountId === actor.accountId
    );
    requireThat(request, 'Request unavailable');
    requireThat(
      actor.role !== 'customer' || actor.personId === request!.personId,
      'Customer mismatch'
    );
    return request!;
  }
  private audit(
    state: PharmacyState,
    actor: Actor,
    id: string,
    type: string,
    from?: string,
    to?: string
  ) {
    state.audit.push({
      id: crypto.randomUUID(),
      actorId: actor.id,
      entityId: id,
      type,
      timestamp: this.now().toISOString(),
      from,
      to,
    });
  }
  private async safe(
    actor: Actor,
    personId: MedicineRequest['personId'],
    items: MedicineRequest['items']
  ) {
    await this.policy.assertPerson(actor.accountId, personId);
    await this.policy.assertConsent(actor.accountId, personId);
    const rules = await this.policy.classify(actor.accountId, items);
    requireThat(
      items.every((item) =>
        rules.some(
          (rule) =>
            rule.itemId === item.id &&
            rule.decision === 'PROCEED' &&
            rule.source.trim() &&
            rule.reason.trim() &&
            Date.parse(rule.effectiveAt) <= this.now().getTime() &&
            Number.isFinite(Date.parse(rule.reviewedAt))
        )
      ),
      'Compliance hold or block'
    );
  }
  async createRequest(
    actor: Actor,
    key: string,
    input: Pick<
      MedicineRequest,
      'personId' | 'items' | 'prescriptions' | 'consents'
    >
  ) {
    requireThat(
      actor.role === 'customer' && actor.personId === input.personId,
      'Customer required'
    );
    requireThat(
      input.items.length > 0 &&
        new Set(input.items.map((i) => i.id)).size === input.items.length &&
        input.items.every(
          (i) =>
            i.id.trim() &&
            i.name.trim() &&
            Number.isSafeInteger(i.quantity) &&
            i.quantity > 0
        ),
      'Invalid medicine items'
    );
    requireThat(
      input.prescriptions.every(
        (rx) =>
          rx.personId === input.personId &&
          rx.files.length > 0 &&
          rx.files.every((f) => privateKey(f.privateStorageKey))
      ),
      'Private prescription reference required'
    );
    requireThat(
      ['privacy', 'prescription_processing'].every((p) =>
        input.consents.some(
          (c) =>
            c.purpose === p &&
            c.status === 'granted' &&
            c.policyVersion.trim() &&
            c.source.trim() &&
            Number.isFinite(Date.parse(c.timestamp))
        )
      ),
      'Purpose-specific consent required'
    );
    await this.policy.authorize(actor);
    return this.run(actor, key, ['create', input], async (state) => {
      await this.safe(actor, input.personId, input.items);
      const id = crypto.randomUUID();
      state.requests.push({
        ...structuredClone(input),
        id,
        pharmacyId: actor.pharmacyId,
        accountId: actor.accountId,
        state: 'DRAFT',
        reviews: [],
        availability: [],
        quotes: [],
        approvedQuoteVersion: null,
        previousOrderId: null,
      });
      this.audit(state, actor, id, 'request_started');
      return id;
    });
  }
  async transitionRequest(
    actor: Actor,
    key: string,
    id: string,
    to: RequestState,
    evidence?: Review | MedicineRequest['availability']
  ) {
    await this.policy.authorize(actor);
    return this.run(actor, key, ['request', id, to, evidence], (state) => {
      const r = this.request(state, actor, id);
      assertTransition(requestTransitions, r.state, to);
      if (to === 'SUBMITTED')
        requireThat(
          ['privacy', 'prescription_processing'].every((p) =>
            r.consents.some((c) => c.purpose === p && c.status === 'granted')
          ),
          'Fresh purpose-specific consent required'
        );
      if (['SUBMITTED', 'CUSTOMER_APPROVED', 'CANCELLED'].includes(to))
        requireThat(actor.role === 'customer', 'Customer required');
      else
        requireThat(
          actor.role === 'staff' || actor.role === 'pharmacist',
          'Pharmacy member required'
        );
      if (to === 'PHARMACIST_REVIEW' || r.state === 'PHARMACIST_REVIEW')
        requireThat(
          actor.role === 'pharmacist',
          'REQUIRES_PHARMACIST_DECISION'
        );
      if (r.state === 'PHARMACIST_REVIEW') {
        const review = evidence as Review | undefined;
        const decision =
          to === 'STOCK_CHECK'
            ? 'APPROVED'
            : to === 'REJECTED'
              ? 'REJECTED'
              : 'CLARIFY';
        requireThat(
          review?.pharmacistId === actor.id &&
            review.decision === decision &&
            review.note.trim(),
          'Review evidence required'
        );
        if (decision === 'APPROVED')
          requireThat(
            !r.items.some((i) => i.prescriptionRequired) ||
              r.prescriptions.length > 0,
            'Prescription required'
          );
        r.reviews.push({ ...review!, timestamp: this.now().toISOString() });
      }
      if (to === 'QUOTE_PREPARATION' && r.state === 'STOCK_CHECK') {
        const stock = evidence as MedicineRequest['availability'];
        requireThat(
          Array.isArray(stock) &&
            r.items.every((i) =>
              stock.some(
                (s) =>
                  s.itemId === i.id &&
                  Number.isSafeInteger(s.availableQuantity) &&
                  s.availableQuantity >= i.quantity
              )
            ),
          'Availability required'
        );
        r.availability = structuredClone(stock);
      }
      requireThat(
        to !== 'QUOTE_SENT' &&
          to !== 'CUSTOMER_APPROVED' &&
          to !== 'CONVERTED_TO_ORDER',
        'Use quote, approval or conversion command'
      );
      const from = r.state;
      r.state = to;
      this.audit(
        state,
        actor,
        id,
        to === 'SUBMITTED'
          ? 'request_submitted'
          : to === 'PHARMACIST_REVIEW'
            ? 'pharmacist_review_started'
            : 'request_transition',
        from,
        to
      );
      return id;
    });
  }
  async attachReorderEvidence(
    actor: Actor,
    key: string,
    id: string,
    evidence: Pick<MedicineRequest, 'prescriptions' | 'consents'>
  ) {
    requireThat(actor.role === 'customer', 'Customer required');
    return this.run(actor, key, ['reorder-evidence', id, evidence], (state) => {
      const r = this.request(state, actor, id);
      requireThat(
        r.state === 'DRAFT' && r.previousOrderId,
        'Draft reorder required'
      );
      requireThat(
        evidence.prescriptions.every(
          (rx) =>
            rx.personId === r.personId &&
            rx.files.length > 0 &&
            rx.files.every((f) => privateKey(f.privateStorageKey))
        ),
        'Private prescription reference required'
      );
      requireThat(
        ['privacy', 'prescription_processing'].every((p) =>
          evidence.consents.some(
            (c) =>
              c.purpose === p &&
              c.status === 'granted' &&
              c.source.trim() &&
              c.policyVersion.trim() &&
              Number.isFinite(Date.parse(c.timestamp))
          )
        ),
        'Fresh purpose-specific consent required'
      );
      r.prescriptions = structuredClone(evidence.prescriptions);
      r.consents = structuredClone(evidence.consents);
      this.audit(state, actor, id, 'reorder_evidence_recorded');
      return id;
    });
  }
  async quote(
    actor: Actor,
    key: string,
    id: string,
    input: Omit<Quote, 'version' | 'totalPaise'>
  ) {
    requireThat(
      actor.role === 'staff' || actor.role === 'pharmacist',
      'Pharmacy member required'
    );
    return this.run(actor, key, ['quote', id, input], (state) => {
      const r = this.request(state, actor, id);
      assertTransition(requestTransitions, r.state, 'QUOTE_SENT');
      requireThat(
        Date.parse(input.expiresAt) > this.now().getTime(),
        'Future quote expiry required'
      );
      requireThat(
        input.items.length === r.items.length &&
          new Set(input.items.map((i) => i.itemId)).size === r.items.length &&
          input.items.every(
            (i) =>
              r.items.some(
                (m) => m.id === i.itemId && m.quantity === i.quantity
              ) &&
              Number.isSafeInteger(i.unitPricePaise) &&
              i.unitPricePaise >= 0
          ),
        'Quote must match reviewed items'
      );
      const totalPaise = input.items.reduce(
        (total, i) => total + i.quantity * i.unitPricePaise,
        0
      );
      requireThat(Number.isSafeInteger(totalPaise), 'Invalid quote total');
      r.quotes.push({
        ...structuredClone(input),
        version: r.quotes.length + 1,
        totalPaise,
      });
      r.state = 'QUOTE_SENT';
      this.audit(state, actor, id, 'quote_created');
      return id;
    });
  }
  async approve(actor: Actor, key: string, id: string, version: number) {
    requireThat(actor.role === 'customer', 'Customer required');
    return this.run(actor, key, ['approve', id, version], (state) => {
      const r = this.request(state, actor, id);
      assertTransition(requestTransitions, r.state, 'CUSTOMER_APPROVED');
      const q = r.quotes.at(-1);
      requireThat(
        q?.version === version &&
          Date.parse(q.expiresAt) > this.now().getTime(),
        'Stale or expired quote'
      );
      r.approvedQuoteVersion = version;
      r.state = 'CUSTOMER_APPROVED';
      this.audit(state, actor, id, 'quote_approved');
      return id;
    });
  }
  async convert(actor: Actor, key: string, id: string) {
    requireThat(
      actor.role === 'staff' || actor.role === 'pharmacist',
      'Pharmacy member required'
    );
    await this.policy.authorize(actor);
    return this.run(actor, key, ['convert', id], (state) => {
      const r = this.request(state, actor, id);
      const existing = state.orders.find((o) => o.requestId === id);
      if (existing) return existing.id;
      assertTransition(requestTransitions, r.state, 'CONVERTED_TO_ORDER');
      const quote = r.quotes.find((q) => q.version === r.approvedQuoteVersion);
      requireThat(quote, 'Approval required');
      const order: Order = {
        id: crypto.randomUUID(),
        requestId: id,
        personId: r.personId,
        pharmacyId: actor.pharmacyId,
        accountId: actor.accountId,
        state: 'APPROVED',
        quote: structuredClone(quote!),
        payment: null,
        finalCheck: null,
        invoice: null,
        delivery: null,
      };
      state.orders.push(order);
      r.state = 'CONVERTED_TO_ORDER';
      this.audit(state, actor, order.id, 'order_created');
      return order.id;
    });
  }
  async transitionOrder(
    actor: Actor,
    key: string,
    id: string,
    to: OrderState,
    evidence?: Order['payment'] | Order['invoice'] | Order['delivery']
  ) {
    requireThat(
      actor.role === 'staff' || actor.role === 'pharmacist',
      'Pharmacy member required'
    );
    return this.run(actor, key, ['order', id, to, evidence], (state) => {
      const o = state.orders.find(
        (o) =>
          o.id === id &&
          o.accountId === actor.accountId &&
          o.pharmacyId === actor.pharmacyId
      );
      requireThat(o, 'Order unavailable');
      assertTransition(orderTransitions, o!.state, to);
      if (to === 'PAYMENT_MODE_SELECTED') {
        const payment = evidence as Order['payment'];
        requireThat(
          payment &&
            ['COD', 'PHARMACY_UPI'].includes(payment.mode) &&
            (payment.mode === 'COD' || payment.reference?.trim()),
          'Manual payment evidence required'
        );
        o!.payment = structuredClone(payment);
      }
      if (to === 'PHARMACIST_FINAL_CHECK') {
        requireThat(
          actor.role === 'pharmacist',
          'REQUIRES_PHARMACIST_DECISION'
        );
        o!.finalCheck = {
          pharmacistId: actor.id,
          timestamp: this.now().toISOString(),
        };
      }
      if (to === 'INVOICED') {
        const invoice = evidence as Order['invoice'];
        requireThat(
          o!.finalCheck &&
            invoice?.number.trim() &&
            privateKey(invoice.privateStorageKey),
          'Final check and private invoice required'
        );
        o!.invoice = structuredClone(invoice);
      }
      if (to === 'DISPATCHED') {
        const delivery = evidence as Order['delivery'];
        requireThat(
          delivery?.rider.trim() && delivery.reference.trim(),
          'Delivery evidence required'
        );
        o!.delivery = structuredClone(delivery);
      }
      const from = o!.state;
      o!.state = to;
      this.audit(
        state,
        actor,
        id,
        to === 'READY_FOR_DISPATCH'
          ? 'order_ready'
          : to === 'DISPATCHED'
            ? 'order_dispatched'
            : to === 'DELIVERED'
              ? 'order_delivered'
              : 'order_transition',
        from,
        to
      );
      return id;
    });
  }
  async reorder(actor: Actor, key: string, orderId: string) {
    requireThat(actor.role === 'customer', 'Customer required');
    return this.run(actor, key, ['reorder', orderId], (state) => {
      const order = state.orders.find(
        (o) =>
          o.id === orderId &&
          o.personId === actor.personId &&
          o.accountId === actor.accountId &&
          o.pharmacyId === actor.pharmacyId &&
          o.state === 'COMPLETED'
      );
      requireThat(order, 'Completed customer order required');
      const previous = this.request(state, actor, order!.requestId);
      const id = crypto.randomUUID();
      state.requests.push({
        ...structuredClone(previous),
        id,
        state: 'DRAFT',
        prescriptions: [],
        consents: [],
        reviews: [],
        availability: [],
        quotes: [],
        approvedQuoteVersion: null,
        previousOrderId: orderId,
      });
      this.audit(state, actor, id, 'reorder_created');
      return id;
    });
  }
}
