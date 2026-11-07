const json = async (response) => {
  const contentType = response.headers.get('content-type') ?? '';
  const raw = await response.text();
  if (contentType.includes('text/html') || /Protected by Vercel Authentication|vercel-auth/i.test(raw)) throw new Error('VERCEL_DEPLOYMENT_PROTECTION_FAILED');
  let body = {};
  try { body = raw ? JSON.parse(raw) : {}; } catch { body = { error: 'invalid_json_response' }; }
  if (!response.ok) throw new Error(`HOSTED_HTTP_${response.status}:${JSON.stringify(body)}`);
  return body;
};

const call = async (baseUrl, session, path, init = {}) => {
  // Deployment protection and application authentication are separate layers.
  // The share credential is process-local and is never logged or persisted.
  const url = new URL(path, baseUrl);
  const share = process.env.WHATSMEDI_E2E_VERCEL_SHARE;
  if (share) url.searchParams.set('_vercel_share', share);
  return json(await fetch(url, {
    ...init,
    headers: {
      authorization: `Bearer ${session.access_token}`,
      'content-type': 'application/json',
      ...(process.env.WHATSMEDI_E2E_VERCEL_BYPASS
        ? { 'x-vercel-protection-bypass': process.env.WHATSMEDI_E2E_VERCEL_BYPASS }
        : {}),
      ...(init.headers ?? {}),
    },
  }));
};

export async function readOwnedOrders(baseUrl, session) {
  const result = await call(baseUrl, session, '/api/v1/whatsmedi/pharmacy/orders');
  const orders = Array.isArray(result.orders) ? result.orders : [];
  return orders;
}

export async function createRepeatRequest(baseUrl, session, input) {
  return call(baseUrl, session, '/api/v1/whatsmedi/pharmacy/requests', {
    method: 'POST',
    headers: { 'idempotency-key': input.idempotencyKey },
    body: JSON.stringify(input),
  });
}

export async function readRequest(baseUrl, session, requestId) {
  return call(baseUrl, session, `/api/v1/whatsmedi/pharmacy/requests/${requestId}`);
}

export async function providerInbox(baseUrl, session) {
  return call(baseUrl, session, '/api/v1/whatsmedi/pharmacy/provider-actions');
}

export async function recordProviderReview(baseUrl, session, requestId) {
  return call(baseUrl, session, '/api/v1/whatsmedi/pharmacy/review-approvals', { method: 'POST', body: JSON.stringify({ requestId }) });
}

export async function createProviderQuote(baseUrl, session, input) {
  return call(baseUrl, session, '/api/v1/whatsmedi/pharmacy/provider-actions', {
    method: 'POST',
    headers: { 'idempotency-key': input.idempotencyKey },
    body: JSON.stringify({ action: 'quote', ...input }),
  });
}
