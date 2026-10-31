import { BridgeError, principal, rpc } from '@/whatsmedi/pharmacy-bridge/authority';

export const runtime = 'nodejs';

type BindingRow = { id: string };
type CatalogueRow = { catalogue_id: string; prescription_required: boolean };

/** Lists only server-authorised request choices for the authenticated account. */
export async function GET() {
  try {
    const { p, db } = await principal();
    const { data: bindings, error: bindingError } = await db
      .from('wm_bridge_bindings')
      .select('id')
      .eq('account_id', p.accountId)
      .eq('active', true);
    if (bindingError) throw new BridgeError('request_options_unavailable', 503);

    const authorisedBindings: string[] = [];
    for (const row of (bindings ?? []) as BindingRow[]) {
      try {
        await rpc(db, 'wm_bridge_authorize', {
          p_account: p.accountId,
          p_customer: p.customerId,
          p_person: p.personId,
          p_binding: row.id,
        });
        authorisedBindings.push(row.id);
      } catch (error) {
        if (!(error instanceof BridgeError) || error.status !== 403) throw error;
      }
    }

    const { data: catalogue, error: catalogueError } = await db
      .from('wm_bridge_product_rules')
      .select('catalogue_id,prescription_required')
      .eq('classification', 'ALLOWED')
      .gt('valid_until', new Date().toISOString())
      .limit(50);
    if (catalogueError) throw new BridgeError('catalogue_unavailable', 503);

    return Response.json(
      {
        bindings: authorisedBindings.map((bindingId) => ({ bindingId })),
        catalogue: ((catalogue ?? []) as CatalogueRow[]).map((item) => ({
          catalogueId: item.catalogue_id,
          prescriptionRequired: item.prescription_required,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    const status = error instanceof BridgeError ? error.status : 503;
    return Response.json(
      { ok: false, error: error instanceof BridgeError ? error.code : 'request_options_unavailable' },
      { status, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
