import {
  binding,
  BridgeError,
  failure,
  isUuid,
  principal,
  requireSameOrigin,
  secretFor,
  verifyGrant,
  readBounded,
} from '@/whatsmedi/pharmacy-bridge/authority';
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const { p, db } = await principal();
    const body = JSON.parse(Buffer.from(await readBounded(request, 8192)).toString());
    if (!isUuid(body?.documentId) || typeof body.uploadGrant !== 'string')
      throw new BridgeError('invalid_document', 400);
    const b = await binding(db, body.bindingId, p.accountId);
    const grant = verifyGrant(body.uploadGrant, p, b.id, secretFor(b));
    const { data, error } = await db
      .from('wm_bridge_documents')
      .select('scan_state,scanner_reference')
      .eq('id', body.documentId)
      .eq('grant_id', grant.id)
      .eq('request_id', grant.requestId)
      .eq('account_id', p.accountId)
      .eq('person_id', p.personId)
      .eq('customer_id', p.customerId)
      .is('attached_at', null)
      .maybeSingle();
    if (error || !data || (data.scan_state === 'CLEAN' && !data.scanner_reference))
      throw new BridgeError('document_unavailable');
    return Response.json(
      { status: data.scan_state },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    return failure(error);
  }
}
