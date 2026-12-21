import { BridgeError, isUuid, type principal, rpc } from './authority';

export type OrderSummary = {
  orderId: string;
  bindingId: string;
  createdAt: string;
  state: string;
  repeatEligible: boolean;
};

export async function orderHistory(
  { db, p, sessionDb }: Awaited<ReturnType<typeof principal>>,
  source?: string
) {
  const rows: unknown = await rpc(sessionDb, 'wm_pharmacy_orders_read', {});
  if (!Array.isArray(rows)) throw new BridgeError('orders_unavailable', 503);
  const candidates: OrderSummary[] = [];
  for (const row of rows) {
    if (
      !row ||
      !isUuid(row.orderId) ||
      row.requestId !== row.orderId ||
      !isUuid(row.bindingId) ||
      typeof row.state !== 'string' ||
      typeof row.createdAt !== 'string'
    )
      throw new BridgeError('orders_unavailable', 503);
    if (source && row.orderId !== source) continue;
    candidates.push({
      orderId: row.orderId,
      bindingId: row.bindingId,
      state: row.state,
      createdAt: row.createdAt,
      repeatEligible: row.state === 'COMPLETED' && row.repeatEligible === true,
    });
  }
  const allowed = new Map<string, boolean>();
  const result: OrderSummary[] = [];
  for (let i = 0; i < candidates.length; i += 75) {
    const batch = candidates.slice(i, i + 75);
    const { data, error } = await db
      .from('wm_bridge_requests')
      .select('id,binding_id')
      .eq('account_id', p.accountId)
      .eq('customer_id', p.customerId)
      .eq('person_id', p.personId)
      .in(
        'id',
        batch.map((order) => order.orderId)
      );
    if (error || !data) throw new BridgeError('orders_unavailable', 503);
    for (const order of batch) {
      const id = order.bindingId;
      if (!data.some((r) => r.id === order.orderId && r.binding_id === id)) continue;
      if (!allowed.has(id)) {
        try {
          await rpc(db, 'wm_bridge_authorize', {
            p_account: p.accountId,
            p_customer: p.customerId,
            p_person: p.personId,
            p_binding: id,
          });
          allowed.set(id, true);
        } catch (error) {
          if (!(error instanceof BridgeError) || error.status !== 403) throw error;
          allowed.set(id, false);
        }
      }
      if (allowed.get(id)) result.push(order);
    }
  }
  return result.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
