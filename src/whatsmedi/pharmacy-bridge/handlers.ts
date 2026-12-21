import { orderHistory } from './order-history';
import { randomUUID } from 'node:crypto';
import { supabaseAdmin } from '@/lib/automations/admin-client';
import { verifyWhatsMediSignature } from '@/lib/integrations/whatsmedi';
import { matchesPrescriptionSignature } from '@/lib/integrations/prescription-file-signature';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import {
  binding,
  BridgeError,
  digest,
  failure,
  isUuid,
  issueGrant,
  principal,
  readBounded,
  requireSameOrigin,
  rpc,
  secretFor,
  verifyGrant,
} from './authority';
export async function grantHandler(request: Request) {
  try {
    requireSameOrigin(request);
    const { p, db } = await principal();
    const limit = await checkRateLimit('bridge:grant:' + p.accountId + ':' + p.customerId, {
      limit: 8,
      windowMs: 60_000,
    });
    if (!limit.success) return rateLimitResponse(limit);
    const body = JSON.parse(Buffer.from(await readBounded(request, 4096)).toString()),
      b = await binding(db, body.bindingId, p.accountId);
    if (
      (body.accountId && body.accountId !== p.accountId) ||
      (body.customerId && body.customerId !== p.customerId)
    )
      throw new BridgeError('identity_scope_denied');
    const { grant, token } = issueGrant(p, b.id, secretFor(b));
    await rpc(db, 'wm_bridge_issue_grant', {
      p_grant: {
        ...grant,
        expiresAt: new Date(grant.expiresAt).toISOString(),
        tokenHash: digest(token),
      },
    });
    return Response.json(
      {
        token,
        bindingId: b.id,
        requestId: grant.requestId,
        expiresAt: grant.expiresAt,
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (e) {
    return failure(e);
  }
}
export async function uploadHandler(request: Request) {
  try {
    requireSameOrigin(request);
    const { p, db } = await principal();
    const bytes = await readBounded(request, 7 * 1024 * 1024);
    const form = await new Request(request.url, {
      method: 'POST',
      headers: request.headers,
      body: Buffer.from(bytes),
    }).formData();
    const b = await binding(db, form.get('bindingId'), p.accountId),
      token = String(form.get('uploadGrant') ?? ''),
      g = verifyGrant(token, p, b.id, secretFor(b));
    const file = form.get('file');
    if (!(file instanceof File) || file.size < 1 || file.size > 6 * 1024 * 1024)
      throw new BridgeError('invalid_file', 400);
    const data = new Uint8Array(await file.arrayBuffer());
    if (!matchesPrescriptionSignature(file.type, data))
      throw new BridgeError('invalid_file_signature', 400);
    const id = randomUUID(),
      storagePath = p.accountId + '/' + g.requestId + '/' + id;
    await rpc(db, 'wm_bridge_reserve_upload', {
      p_id: g.id,
      p_account: p.accountId,
      p_customer: p.customerId,
      p_person: p.personId,
      p_session: p.sessionHash,
      p_token_hash: digest(token),
      p_document: {
        id,
        storagePath,
        mime: file.type,
        size: file.size,
        sha256: digest(data),
      },
    });
    // Unscanned or failed uploads cannot activate or attach. No malware attestation is fabricated.
    const uploaded = await db.storage
      .from('whatsmedi-bridge-quarantine')
      .upload(storagePath, data, { contentType: file.type, upsert: false });
    if (uploaded.error) throw new BridgeError('private_storage_unavailable', 503);
    return Response.json(
      {
        documentId: id,
        requestId: g.requestId,
        status: 'QUARANTINED',
        activationReady: false,
      },
      { status: 202, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (e) {
    return failure(e);
  }
}
export async function requestHandler(request: Request) {
  try {
    requireSameOrigin(request);
    const context = await principal();
    const { p, db } = context;
    const body = JSON.parse(Buffer.from(await readBounded(request, 64 * 1024)).toString()),
      b = await binding(db, body.bindingId, p.accountId);
    if (
      (body.accountId && body.accountId !== p.accountId) ||
      (body.customerId && body.customerId !== p.customerId)
    )
      throw new BridgeError('identity_scope_denied');
    if (
      !Array.isArray(body.items) ||
      body.items.length > 50 ||
      body.items.some((x: unknown) => typeof x !== 'string' || x.length > 80)
    )
      throw new BridgeError('invalid_items', 400);
    if (
      !Array.isArray(body.documentIds) ||
      body.documentIds.length > 8 ||
      body.documentIds.some((x: unknown) => !isUuid(x))
    )
      throw new BridgeError('invalid_documents', 400);
    const origin = body.origin ?? 'STANDARD';
    if (!['STANDARD', 'REFILL', 'REORDER'].includes(origin))
      throw new BridgeError('invalid_request_origin', 400);
    if (origin !== 'STANDARD') {
      if (
        body.currentNeedConfirmed !== true ||
        typeof body.sourceOrderId !== 'string' ||
        !body.sourceOrderId ||
        typeof body.idempotencyKey !== 'string' ||
        !body.idempotencyKey
      ) {
        throw new BridgeError('repeat_request_confirmation_required', 400);
      }
      if (
        body.sourceRequestId !== undefined &&
        (typeof body.sourceRequestId !== 'string' || !body.sourceRequestId)
      )
        throw new BridgeError('invalid_source_request', 400);
    }
    const key = request.headers.get('idempotency-key');
    if (!key || key.length > 100) throw new BridgeError('idempotency_key_required', 400);
    if (origin !== 'STANDARD' && body.idempotencyKey !== key)
      throw new BridgeError('idempotency_key_mismatch', 400);
    if (origin !== 'STANDARD') {
      if (!isUuid(body.sourceOrderId) || body.sourceRequestId !== body.sourceOrderId)
        throw new BridgeError('invalid_repeat_source', 400);
      const [source] = await orderHistory(context, body.sourceOrderId);
      if (!source?.repeatEligible || source.bindingId !== b.id)
        throw new BridgeError('repeat_denied');
    }
    const grant = body.documentIds.length
      ? verifyGrant(String(body.uploadGrant ?? ''), p, b.id, secretFor(b))
      : null;
    const payload = {
        items: body.items,
        documentIds: body.documentIds,
        repeat:
          origin === 'STANDARD'
            ? undefined
            : {
                origin,
                sourceOrderId: body.sourceOrderId,
                sourceRequestId: body.sourceRequestId ?? null,
                currentNeedConfirmed: true,
                idempotencyKey: body.idempotencyKey,
              },
      },
      fingerprint = digest(JSON.stringify({ bindingId: b.id, payload }));
    const result = await rpc(db, 'wm_bridge_submit', {
      p_request: {
        ...p,
        id: grant?.requestId ?? randomUUID(),
        bindingId: b.id,
        clientKey: key,
        fingerprint,
        items: body.items,
        payload,
      },
      p_documents: body.documentIds,
      p_session: p.sessionHash,
    });
    return Response.json(
      {
        ok: false,
        accepted: true,
        ...result,
        scope: 'OPERATIONAL_CRM_PROJECTION',
      },
      {
        status:
          result.status === 'DEAD' || result.status === 'UNRESOLVED'
            ? 409
            : result.status === 'DONE'
              ? 200
              : 202,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  } catch (e) {
    return failure(e);
  }
}
export async function eventHandler(request: Request) {
  try {
    const raw = Buffer.from(await readBounded(request, 64 * 1024)).toString(),
      event = JSON.parse(raw),
      db = supabaseAdmin(),
      b = await binding(db, request.headers.get('x-whatsmedi-binding-id'));
    if (
      !verifyWhatsMediSignature({
        rawBody: raw,
        timestamp: request.headers.get('x-whatsmedi-timestamp') ?? '',
        signature: request.headers.get('x-whatsmedi-signature') ?? '',
        secret: secretFor(b),
      })
    )
      throw new BridgeError('invalid_signature', 401);
    if (
      event.schemaVersion !== 2 ||
      event.issuer !== b.issuer ||
      event.providerId !== b.provider_id ||
      event.branchId !== b.branch_id ||
      event.wabaId !== b.waba_id ||
      event.phoneNumberId !== b.phone_number_id ||
      typeof event.eventId !== 'string' ||
      !event.eventId ||
      event.eventId.length > 80 ||
      !isUuid(event.requestId) ||
      !Number.isSafeInteger(event.sequence) ||
      event.sequence < 1 ||
      !['REQUESTED', 'QUOTED', 'ORDERED', 'FULFILMENT', 'COMPLETED', 'EXCEPTION'].includes(
        event.state
      ) ||
      Object.keys(event).some(
        (k) =>
          ![
            'schemaVersion',
            'issuer',
            'providerId',
            'branchId',
            'wabaId',
            'phoneNumberId',
            'eventId',
            'requestId',
            'sequence',
            'state',
          ].includes(k)
      )
    )
      throw new BridgeError('event_scope_denied', 400);
    const result = await rpc(db, 'wm_bridge_enqueue', {
        p_binding: b.id,
        p_event: event,
        p_fingerprint: digest(raw),
      }),
      done = result.status === 'DONE';
    return Response.json(
      { ok: done, accepted: result.status !== 'DEAD', ...result },
      {
        status: done ? 200 : result.status === 'DEAD' ? 409 : 202,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  } catch (e) {
    return failure(e);
  }
}
